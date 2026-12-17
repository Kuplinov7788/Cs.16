import {
  CanvasTexture,
  LinearMipmapLinearFilter,
  NearestFilter,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';
import type { SolidLook } from '@tactical/shared';

/**
 * Procedural retro textures (D-016): generated on a canvas at runtime, no external assets.
 * Deterministic (seeded PRNG) so every load looks the same.
 */

const SIZE = 128;

/** World metres covered by one texture repeat, per look. */
export const TEXTURE_TILE_METERS: Readonly<Record<SolidLook, number>> = {
  sand: 4,
  plaster: 2,
  concrete: 2,
  stone: 1.5,
  woodCrate: 1,
  metalCrate: 1,
  adobe: 2.5,
  cloth: 2,
  whitewash: 2,
  roofTile: 1.5,
  cobble: 2,
  shutter: 1,
};

const mulberry32 = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const hex = (r: number, g: number, b: number) =>
  `rgb(${Math.max(0, Math.min(255, Math.round(r)))},${Math.max(0, Math.min(255, Math.round(g)))},${Math.max(0, Math.min(255, Math.round(b)))})`;

/** Fills the canvas with a base colour plus per-pixel-block noise. */
const noiseFill = (
  ctx: CanvasRenderingContext2D,
  base: [number, number, number],
  amount: number,
  block: number,
  rand: () => number,
) => {
  for (let y = 0; y < SIZE; y += block) {
    for (let x = 0; x < SIZE; x += block) {
      const n = (rand() - 0.5) * amount;
      ctx.fillStyle = hex(base[0] + n, base[1] + n, base[2] + n * 0.8);
      ctx.fillRect(x, y, block, block);
    }
  }
};

const painters: Record<SolidLook, (ctx: CanvasRenderingContext2D, rand: () => number) => void> = {
  sand: (ctx, rand) => {
    noiseFill(ctx, [201, 168, 112], 26, 2, rand);
    ctx.globalAlpha = 0.18;
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 ? '#a9834e' : '#e0c48e';
      const y = rand() * SIZE;
      ctx.fillRect(0, y, SIZE, 2 + rand() * 3);
    }
    ctx.globalAlpha = 1;
  },
  plaster: (ctx, rand) => {
    noiseFill(ctx, [214, 196, 158], 18, 2, rand);
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#9c8458';
    for (let i = 0; i < 14; i++) ctx.fillRect(rand() * SIZE, rand() * SIZE, 3 + rand() * 6, 2 + rand() * 4);
    ctx.globalAlpha = 1;
  },
  concrete: (ctx, rand) => {
    noiseFill(ctx, [150, 146, 136], 22, 2, rand);
    ctx.fillStyle = 'rgba(60,58,52,0.55)';
    ctx.fillRect(0, 0, SIZE, 2);
    ctx.fillRect(0, 0, 2, SIZE);
  },
  stone: (ctx, rand) => {
    noiseFill(ctx, [168, 150, 120], 20, 2, rand);
    ctx.fillStyle = 'rgba(70,58,40,0.6)';
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      const y = (r * SIZE) / rows;
      ctx.fillRect(0, y, SIZE, 2);
      const offset = r % 2 ? SIZE / 4 : 0;
      for (let c = 0; c <= 2; c++) ctx.fillRect(offset + (c * SIZE) / 2, y, 2, SIZE / rows);
    }
  },
  woodCrate: (ctx, rand) => {
    noiseFill(ctx, [146, 98, 50], 20, 2, rand);
    ctx.fillStyle = 'rgba(70,40,15,0.55)';
    for (let i = 1; i < 6; i++) ctx.fillRect(0, (i * SIZE) / 6, SIZE, 2); // planks
    ctx.fillStyle = '#6b4220';
    const frame = 12;
    ctx.fillRect(0, 0, SIZE, frame);
    ctx.fillRect(0, SIZE - frame, SIZE, frame);
    ctx.fillRect(0, 0, frame, SIZE);
    ctx.fillRect(SIZE - frame, 0, frame, SIZE);
    ctx.strokeStyle = '#6b4220';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(frame, frame);
    ctx.lineTo(SIZE - frame, SIZE - frame);
    ctx.stroke();
  },
  metalCrate: (ctx, rand) => {
    noiseFill(ctx, [92, 108, 116], 14, 2, rand);
    ctx.fillStyle = 'rgba(30,38,42,0.6)';
    for (let i = 1; i < 8; i++) ctx.fillRect((i * SIZE) / 8, 8, 2, SIZE - 16); // ridges
    ctx.fillStyle = '#3c474d';
    ctx.fillRect(0, 0, SIZE, 8);
    ctx.fillRect(0, SIZE - 8, SIZE, 8);
    ctx.fillStyle = '#c9d2d6';
    for (const [x, y] of [
      [4, 4],
      [SIZE - 6, 4],
      [4, SIZE - 6],
      [SIZE - 6, SIZE - 6],
    ] as const)
      ctx.fillRect(x, y, 2, 2);
  },
  adobe: (ctx, rand) => {
    // Sun-dried mud bricks: warm brown, uneven courses with darker mortar and straw specks.
    noiseFill(ctx, [178, 132, 88], 24, 2, rand);
    const rows = 8;
    ctx.fillStyle = 'rgba(96,64,36,0.5)';
    for (let r = 0; r < rows; r++) {
      const y = (r * SIZE) / rows;
      ctx.fillRect(0, y, SIZE, 2);
      const offset = r % 2 ? SIZE / 6 : 0;
      for (let c = 0; c < 3; c++) ctx.fillRect(offset + (c * SIZE) / 3 + rand() * 4, y, 2, SIZE / rows);
    }
    ctx.fillStyle = 'rgba(226,196,130,0.55)';
    for (let i = 0; i < 40; i++) ctx.fillRect(rand() * SIZE, rand() * SIZE, 2 + rand() * 3, 1);
  },
  cloth: (ctx, rand) => {
    // Striped market awning: faded red and cream.
    const stripes = 8;
    for (let s = 0; s < stripes; s++) {
      const x = (s * SIZE) / stripes;
      const base: [number, number, number] = s % 2 ? [226, 214, 186] : [168, 58, 44];
      for (let y = 0; y < SIZE; y += 4) {
        const n = (rand() - 0.5) * 14;
        ctx.fillStyle = hex(base[0] + n, base[1] + n, base[2] + n);
        ctx.fillRect(x, y, SIZE / stripes, 4);
      }
    }
  },
  whitewash: (ctx, rand) => {
    // Lime-washed wall: near white with a cool tint, uneven brush patches and a few hairline cracks.
    noiseFill(ctx, [236, 234, 226], 10, 2, rand);
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#8f9aa6';
    for (let i = 0; i < 10; i++) ctx.fillRect(rand() * SIZE, rand() * SIZE, 8 + rand() * 18, 4 + rand() * 10);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#9a9488';
    for (let i = 0; i < 3; i++) {
      let x = rand() * SIZE;
      let y = rand() * SIZE;
      for (let k = 0; k < 10; k++) {
        ctx.fillRect(x, y, 1, 2);
        x += Math.round((rand() - 0.5) * 3);
        y += 2;
      }
    }
    ctx.globalAlpha = 1;
  },
  roofTile: (ctx, rand) => {
    // Terracotta tiles: rows of rounded tiles, a shadow under each row, joints offset row to row.
    noiseFill(ctx, [176, 84, 52], 18, 2, rand);
    const rows = 8;
    const h = SIZE / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * h;
      ctx.fillStyle = 'rgba(92,36,20,0.6)';
      ctx.fillRect(0, y + h - 3, SIZE, 3);
      ctx.fillStyle = 'rgba(232,150,104,0.35)';
      ctx.fillRect(0, y + 1, SIZE, 2);
      const offset = r % 2 ? h / 2 : 0;
      ctx.fillStyle = 'rgba(92,36,20,0.45)';
      for (let c = 0; c <= rows; c++) ctx.fillRect(offset + c * h, y, 2, h);
    }
  },
  cobble: (ctx, rand) => {
    // Cobblestones: rounded grey-beige stones in loose rows, dark joints between them.
    ctx.fillStyle = '#6f675c';
    ctx.fillRect(0, 0, SIZE, SIZE);
    const rows = 8;
    const h = SIZE / rows;
    for (let r = 0; r < rows; r++) {
      let x = r % 2 ? -h / 2 : 0;
      while (x < SIZE) {
        const w = h * (0.8 + rand() * 0.6);
        const shade = 150 + rand() * 40;
        ctx.fillStyle = hex(shade, shade - 6, shade - 16);
        ctx.fillRect(x + 2, r * h + 2, w - 3, h - 3);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(x + 3, r * h + 3, w - 6, 2);
        x += w;
      }
    }
  },
  shutter: (ctx, rand) => {
    // Painted wooden shutter: faded blue vertical planks, dark gaps, worn spots showing the wood.
    noiseFill(ctx, [52, 104, 156], 16, 2, rand);
    ctx.fillStyle = 'rgba(16,34,56,0.6)';
    for (let i = 1; i < 6; i++) ctx.fillRect((i * SIZE) / 6, 0, 2, SIZE);
    ctx.fillRect(0, SIZE / 3, SIZE, 3);
    ctx.fillRect(0, (2 * SIZE) / 3, SIZE, 3);
    ctx.fillStyle = 'rgba(150,112,70,0.7)';
    for (let i = 0; i < 12; i++) ctx.fillRect(rand() * SIZE, rand() * SIZE, 2 + rand() * 4, 1 + rand() * 2);
  },
};

const LOOK_SEEDS: Record<SolidLook, number> = {
  sand: 11,
  plaster: 23,
  concrete: 37,
  stone: 41,
  woodCrate: 53,
  metalCrate: 67,
  adobe: 79,
  cloth: 83,
  whitewash: 89,
  roofTile: 97,
  cobble: 101,
  shutter: 107,
};

export const createLookTexture = (look: SolidLook, maxAnisotropy: number): Texture => {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  painters[look](ctx, mulberry32(LOOK_SEEDS[look]));
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = NearestFilter; // crisp retro pixels up close
  texture.minFilter = LinearMipmapLinearFilter; // no shimmering in the distance
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};
