'use client';

import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BoxGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { createBombPose, type BombPose, type BombsiteMarker } from '@/game/runtime/types';

/** Bomb on the ground (original look, D-009): a strapped charge with a display and a light, about 30 cm long. */
const BOMB_SIZE = { x: 0.3, y: 0.09, z: 0.2 } as const;
const CHARGE = '#3d4030';
const STRAP = '#2a2620';
const DISPLAY = '#6fae5a';
const LIGHT_ON = '#ff3b2f';
const LIGHT_DEFUSED = '#46d16a';
/** Blink period of the light: slow right after the plant, fast at the end of the fuse, s. */
const BLINK_SLOW = 1;
const BLINK_FAST = 0.2;
/** Share of each blink period the light is on. */
const BLINK_ON = 0.3;

/** Site paint: a yellow outline and a big stencilled letter. */
const PAINT = '#d9b23a';
const OUTLINE_WIDTH = 0.12;
const PAINT_LIFT = 0.004;
const LETTER_SIZE = 2.6;
const LETTER_TEXTURE_PX = 256;

interface Resources {
  readonly bomb: Group;
  readonly light: MeshStandardMaterial;
  readonly pose: BombPose;
  dispose(): void;
}

const paintMaterial = (): MeshStandardMaterial =>
  new MeshStandardMaterial({ color: PAINT, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });

const letterTexture = (letter: string): CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = LETTER_TEXTURE_PX;
  canvas.height = LETTER_TEXTURE_PX;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = PAINT;
    ctx.font = `900 ${Math.round(LETTER_TEXTURE_PX * 0.8)}px "Arial Black", Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.9;
    ctx.fillText(letter, LETTER_TEXTURE_PX / 2, LETTER_TEXTURE_PX / 2 + LETTER_TEXTURE_PX * 0.04);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

/** Outline and letter of each site, lying on its floor; the letter reads upright from the south (+Z). */
const createSites = (group: Group, markers: readonly BombsiteMarker[]): (() => void) => {
  const disposers: (() => void)[] = [];
  const outline = paintMaterial();
  const strip = new BoxGeometry(1, 0.01, 1);
  disposers.push(() => outline.dispose(), () => strip.dispose());
  for (const m of markers) {
    const y = m.floorY + PAINT_LIFT;
    const sides: [number, number, number, number][] = [
      [m.x, m.z - m.sizeZ / 2 + OUTLINE_WIDTH / 2, m.sizeX, OUTLINE_WIDTH],
      [m.x, m.z + m.sizeZ / 2 - OUTLINE_WIDTH / 2, m.sizeX, OUTLINE_WIDTH],
      [m.x - m.sizeX / 2 + OUTLINE_WIDTH / 2, m.z, OUTLINE_WIDTH, m.sizeZ],
      [m.x + m.sizeX / 2 - OUTLINE_WIDTH / 2, m.z, OUTLINE_WIDTH, m.sizeZ],
    ];
    for (const [x, z, sx, sz] of sides) {
      const mesh = new Mesh(strip, outline);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, 1, sz);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    const texture = letterTexture(m.id);
    const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const plane = new PlaneGeometry(LETTER_SIZE, LETTER_SIZE);
    const letter = new Mesh(plane, material);
    letter.rotation.x = -Math.PI / 2;
    letter.position.set(m.x, y + PAINT_LIFT, m.z);
    group.add(letter);
    disposers.push(() => texture.dispose(), () => material.dispose(), () => plane.dispose());
  }
  return () => disposers.forEach((d) => d());
};

const createBomb = (group: Group): Resources => {
  const bomb = new Group();
  bomb.visible = false;
  const box = new BoxGeometry(1, 1, 1);
  const charge = new MeshStandardMaterial({ color: CHARGE, roughness: 0.8 });
  const strap = new MeshStandardMaterial({ color: STRAP, roughness: 0.9 });
  const display = new MeshStandardMaterial({ color: DISPLAY, emissive: DISPLAY, emissiveIntensity: 0.6 });
  const light = new MeshStandardMaterial({ color: '#3a1512', emissive: LIGHT_ON, emissiveIntensity: 0 });
  const part = (material: MeshStandardMaterial, size: [number, number, number], at: [number, number, number]) => {
    const mesh = new Mesh(box, material);
    mesh.scale.set(...size);
    mesh.position.set(...at);
    bomb.add(mesh);
  };
  const { x, y, z } = BOMB_SIZE;
  part(charge, [x, y, z], [0, y / 2, 0]);
  part(strap, [0.02, y + 0.005, z + 0.005], [-x / 3, y / 2, 0]);
  part(strap, [0.02, y + 0.005, z + 0.005], [x / 3, y / 2, 0]);
  part(display, [0.09, 0.008, 0.04], [-0.05, y + 0.004, -0.03]);
  part(light, [0.025, 0.02, 0.025], [0.07, y + 0.01, -0.04]);
  group.add(bomb);
  return {
    bomb,
    light,
    pose: createBombPose(),
    dispose: () => {
      box.dispose();
      charge.dispose();
      strap.dispose();
      display.dispose();
      light.dispose();
    },
  };
};

/** Blink: on for a share of each period; the period shortens as the fuse runs down. */
const lightOn = (pose: BombPose): boolean => {
  if (pose.fuseLeft === null) return false;
  const k = Math.min(1, Math.max(0, pose.fuseLeft / Math.max(pose.fuseSeconds, 1e-6)));
  const period = BLINK_FAST + (BLINK_SLOW - BLINK_FAST) * k;
  const elapsed = pose.fuseSeconds - pose.fuseLeft;
  return elapsed % period < period * BLINK_ON;
};

/** Bombsite paint on the ground and the bomb when it lies on the ground (dropped or planted, D-035). */
export function BombView({ runtime }: { runtime: GameRuntime }) {
  const group = useRef<Group>(null);
  const resources = useRef<Resources | null>(null);

  useEffect(() => {
    const g = group.current;
    if (!g) return undefined;
    const disposeSites = createSites(g, runtime.bombsiteMarkers);
    const created = createBomb(g);
    resources.current = created;
    return () => {
      resources.current = null;
      g.clear();
      created.dispose();
      disposeSites();
    };
  }, [runtime]);

  useFrame(() => {
    const r = resources.current;
    if (!r) return;
    const pose = runtime.getBombPose(r.pose);
    r.bomb.visible = pose.visible;
    if (!pose.visible) return;
    r.bomb.position.set(pose.x, pose.y, pose.z);
    r.light.emissive.set(pose.defused ? LIGHT_DEFUSED : LIGHT_ON);
    r.light.emissiveIntensity = pose.defused || lightOn(pose) ? 2.5 : 0;
  });

  return <group ref={group} />;
}
