'use client';

import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  DoubleSide,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  type Group,
} from 'three';
import { DEFAULT_RENDER_CONFIG, type GrenadeEffect } from '@tactical/shared';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { SMOKE_CENTRE_LIFT, smokePuffs } from '@/game/render/smokeModel';

const R = DEFAULT_RENDER_CONFIG;
const BODY_COLOR: Readonly<Record<GrenadeEffect, string>> = { explosive: '#4f5634', flash: '#8a8f94', smoke: '#5a6a78' };
const FIREBALL: Readonly<Record<Exclude<GrenadeEffect, 'smoke'>, { color: string; from: number; to: number }>> = {
  explosive: { color: '#ff9a3c', from: 0.4, to: 3.2 },
  flash: { color: '#ffffff', from: 0.2, to: 1.4 },
};
/** The bomb's blast (D-035): a much bigger, longer fireball. */
const BOMB_FIREBALL = { color: '#ff7a2a', from: 1, to: 9 };
const SMOKE_COLOR = '#b9bcbe';
const SMOKE_EMISSIVE = '#6c6f71';
const PUFFS = smokePuffs(R.smokePuffs);

interface Resources {
  readonly flying: readonly Mesh[];
  readonly bodyMaterials: Readonly<Record<GrenadeEffect, MeshStandardMaterial>>;
  readonly fireballs: readonly { mesh: Mesh; material: MeshBasicMaterial }[];
  /** The bomb's fireball: drawn from inside too, since it swallows a player standing close (D-035). */
  readonly bombFireball: { mesh: Mesh; material: MeshBasicMaterial };
  readonly smoke: InstancedMesh;
  readonly scratch: Object3D;
  readonly color: Color;
  dispose(): void;
}

const createResources = (group: Group): Resources => {
  const body = new BoxGeometry(0.07, 0.1, 0.07);
  const bodyMaterials = {
    explosive: new MeshStandardMaterial({ color: BODY_COLOR.explosive, roughness: 0.7 }),
    flash: new MeshStandardMaterial({ color: BODY_COLOR.flash, roughness: 0.5 }),
    smoke: new MeshStandardMaterial({ color: BODY_COLOR.smoke, roughness: 0.7 }),
  };
  const flying = Array.from({ length: R.maxFlyingGrenades }, () => {
    const mesh = new Mesh(body, bodyMaterials.explosive);
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  });
  const ball = new SphereGeometry(1, 20, 14);
  const fireballs = Array.from({ length: R.maxExplosionEffects }, () => {
    const material = new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    const mesh = new Mesh(ball, material);
    mesh.visible = false;
    group.add(mesh);
    return { mesh, material };
  });
  const bombMaterial = new MeshBasicMaterial({
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: DoubleSide,
    color: BOMB_FIREBALL.color,
  });
  const bombMesh = new Mesh(ball, bombMaterial);
  bombMesh.visible = false;
  group.add(bombMesh);
  const puff = new IcosahedronGeometry(1, 1);
  // Self-lit enough that the side away from the sun stays light grey (smoke scatters light; it is never dark).
  const smokeMaterial = new MeshLambertMaterial({ color: '#ffffff', emissive: SMOKE_EMISSIVE });
  const smoke = new InstancedMesh(puff, smokeMaterial, R.maxSmokeClouds * PUFFS.length);
  smoke.count = 0;
  smoke.frustumCulled = false; // instances move; the shared bounding sphere would be stale
  group.add(smoke);
  return {
    flying,
    bodyMaterials,
    fireballs,
    bombFireball: { mesh: bombMesh, material: bombMaterial },
    smoke,
    scratch: new Object3D(),
    color: new Color(),
    dispose: () => {
      body.dispose();
      for (const m of Object.values(bodyMaterials)) m.dispose();
      ball.dispose();
      for (const f of fireballs) f.material.dispose();
      bombMaterial.dispose();
      puff.dispose();
      smokeMaterial.dispose();
      smoke.dispose();
    },
  };
};

const drawFlying = (r: Resources, runtime: GameRuntime, time: number): void => {
  for (const m of r.flying) m.visible = false;
  let i = 0;
  runtime.forEachGrenade((seq, effect, x, y, z) => {
    const mesh = r.flying[i++];
    if (!mesh) return;
    mesh.visible = true;
    mesh.material = r.bodyMaterials[effect];
    mesh.position.set(x, y, z);
    mesh.rotation.set(time * 9 + seq, time * 5, 0); // tumbling
  });
};

const drawFireballs = (r: Resources, runtime: GameRuntime): void => {
  const { events } = runtime.getDetonations();
  r.bombFireball.mesh.visible = false;
  r.fireballs.forEach((slot, i) => {
    const event = events[i];
    const age = event ? runtime.detonationAge(event) : Number.POSITIVE_INFINITY;
    const t = age / (event?.bomb ? R.bombExplosionSeconds : R.explosionSeconds);
    slot.mesh.visible = false;
    if (!event || event.effect === 'smoke' || t >= 1) return;
    const look = event.bomb ? BOMB_FIREBALL : FIREBALL[event.effect];
    const target = event.bomb ? r.bombFireball : slot;
    const grow = 1 - (1 - t) ** 3;
    target.mesh.visible = true;
    target.mesh.position.set(event.point.x, event.point.y + 0.3, event.point.z);
    target.mesh.scale.setScalar(look.from + (look.to - look.from) * grow);
    target.material.color.set(look.color);
    target.material.opacity = 0.9 * (1 - t);
  });
};

const drawSmoke = (r: Resources, runtime: GameRuntime): void => {
  const { smoke, scratch, color } = r;
  let n = 0;
  runtime.forEachSmoke((_seq, point, radius) => {
    if (n + PUFFS.length > smoke.instanceMatrix.count) return;
    for (const p of PUFFS) {
      scratch.position.set(point.x + p.x * radius, point.y + (SMOKE_CENTRE_LIFT + p.y) * radius, point.z + p.z * radius);
      scratch.scale.setScalar(p.scale * radius);
      scratch.updateMatrix();
      smoke.setMatrixAt(n, scratch.matrix);
      smoke.setColorAt(n, color.set(SMOKE_COLOR).multiplyScalar(p.shade));
      n++;
    }
  });
  smoke.count = n;
  smoke.instanceMatrix.needsUpdate = true;
  if (smoke.instanceColor) smoke.instanceColor.needsUpdate = true;
};

/**
 * Grenades in the air, explosion and flash fireballs, smoke clouds (D-033). Nothing here casts shadows (the shadow
 * map is static, D-027). Smoke puffs are opaque, so a cloud hides what is behind it.
 */
export function GrenadeEffects({ runtime }: { runtime: GameRuntime }) {
  const group = useRef<Group>(null);
  const resources = useRef<Resources | null>(null);

  useEffect(() => {
    const g = group.current;
    if (!g) return undefined;
    const created = createResources(g);
    resources.current = created;
    return () => {
      resources.current = null;
      g.clear();
      created.dispose();
    };
  }, []);

  useFrame(({ clock }) => {
    const r = resources.current;
    if (!r) return;
    drawFlying(r, runtime, clock.elapsedTime);
    drawFireballs(r, runtime);
    drawSmoke(r, runtime);
  });

  return <group ref={group} />;
}
