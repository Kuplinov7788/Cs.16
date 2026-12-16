'use client';

import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DEFAULT_RENDER_CONFIG } from '@tactical/shared';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { createViewmodelState, type ViewmodelState } from '@/game/runtime/types';
import {
  VIEWMODELS,
  VIEWMODEL_FOR_CATEGORY,
  createViewmodelPose,
  viewmodelPose,
  type ViewmodelDefinition,
  type ViewmodelPose,
  type ViewmodelKind,
} from '@/game/render/viewmodelModel';

const ANIMATION = {
  bobAmplitude: DEFAULT_RENDER_CONFIG.viewmodelBobAmplitude,
  bobPerMeter: DEFAULT_RENDER_CONFIG.viewmodelBobPerMeter,
  muzzleFlashSeconds: DEFAULT_RENDER_CONFIG.muzzleFlashSeconds,
};

/** All boxes of one model merged into a vertex-coloured geometry (one draw call per weapon). */
const createModelGeometry = (model: ViewmodelDefinition): BufferGeometry => {
  const color = new Color();
  const parts = model.parts.map(({ size: [sx, sy, sz], center: [cx, cy, cz], color: hex }) => {
    const box = new BoxGeometry(sx, sy, sz).translate(cx, cy, cz);
    color.set(hex);
    const count = box.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3);
    box.setAttribute('color', new BufferAttribute(colors, 3));
    return box;
  });
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('Viewmodel geometry could not be merged');
  return merged;
};

/** Scene, camera and models of the weapon view, plus reused per-frame objects. */
interface ViewmodelResources {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly holder: Group;
  readonly models: ReadonlyMap<ViewmodelKind, { readonly group: Group; readonly flash: Mesh | null }>;
  readonly state: ViewmodelState;
  readonly pose: ViewmodelPose;
  dispose(): void;
}

const createResources = (): ViewmodelResources => {
  const scene = new Scene();
  const camera = new PerspectiveCamera(DEFAULT_RENDER_CONFIG.viewmodelFovDeg, 1, 0.01, 5);
  scene.add(new AmbientLight('#ffffff', 1.8));
  const key = new DirectionalLight('#fff1dc', 2.8);
  key.position.set(0.6, 1, 0.4);
  scene.add(key);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.2 });
  const flashGeometry = new BoxGeometry(0.06, 0.06, 0.1);
  const flashMaterial = new MeshBasicMaterial({
    color: '#ffcf70',
    transparent: true,
    opacity: 0.85,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const holder = new Group();
  scene.add(holder);
  const geometries: BufferGeometry[] = [];
  const models = new Map<ViewmodelKind, { group: Group; flash: Mesh | null }>();
  for (const [kind, model] of Object.entries(VIEWMODELS) as [ViewmodelKind, ViewmodelDefinition][]) {
    const group = new Group();
    const geometry = createModelGeometry(model);
    geometries.push(geometry);
    group.add(new Mesh(geometry, material));
    let flash: Mesh | null = null;
    if (model.muzzle) {
      flash = new Mesh(flashGeometry, flashMaterial);
      flash.position.set(...model.muzzle);
      flash.visible = false;
      group.add(flash);
    }
    group.visible = false;
    holder.add(group);
    models.set(kind, { group, flash });
  }
  return {
    scene,
    camera,
    holder,
    models,
    state: createViewmodelState(),
    pose: createViewmodelPose(),
    dispose: () => {
      for (const g of geometries) g.dispose();
      material.dispose();
      flashGeometry.dispose();
      flashMaterial.dispose();
    },
  };
};

/** Only the active weapon's model is visible. */
const showModel = (r: ViewmodelResources, kind: ViewmodelKind | null): void => {
  for (const [k, m] of r.models) m.group.visible = k === kind;
};

/**
 * First-person weapon model (D-030). It lives in its own scene with its own camera and field of view, drawn after
 * the world with a cleared depth buffer: it never sticks into walls and the scope zoom does not stretch it. This
 * component takes over rendering (`useFrame` priority 1), so it also draws the main scene.
 */
export function Viewmodel({ runtime }: { runtime: GameRuntime }) {
  const resources = useRef<ViewmodelResources | null>(null);

  useEffect(() => {
    const created = createResources();
    resources.current = created;
    return () => {
      resources.current = null;
      created.dispose();
    };
  }, []);

  useFrame(({ gl, scene, camera, size }) => {
    gl.autoClear = true;
    gl.render(scene, camera);

    const r = resources.current;
    if (!r) return;
    const state = runtime.getViewmodelState(r.state);
    const kind = state.category ? VIEWMODEL_FOR_CATEGORY[state.category] : null;
    showModel(r, kind);
    if (!kind || state.scoped) return; // the scope overlay replaces the model

    const model = VIEWMODELS[kind];
    const pose = viewmodelPose(kind, state, ANIMATION, r.pose);
    r.holder.position.set(model.offset[0] + pose.x, model.offset[1] + pose.y, model.offset[2] + pose.z);
    r.holder.rotation.set(pose.pitch, pose.yaw, pose.roll, 'YXZ');
    const flash = r.models.get(kind)?.flash;
    if (flash) flash.visible = pose.flash;

    const aspect = size.width / Math.max(1, size.height);
    if (r.camera.aspect !== aspect) {
      r.camera.aspect = aspect;
      r.camera.updateProjectionMatrix();
    }
    gl.autoClear = false;
    gl.clearDepth();
    gl.render(r.scene, r.camera);
    gl.autoClear = true;
  }, 1);

  return null;
}
