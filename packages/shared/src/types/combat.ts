/** Body zones of damage hitboxes (D-029). Order: top to bottom. */
export const HIT_ZONES = ['head', 'chest', 'stomach', 'legs'] as const;
export type HitZone = (typeof HIT_ZONES)[number];

export const isHitZone = (value: unknown): value is HitZone =>
  typeof value === 'string' && (HIT_ZONES as readonly string[]).includes(value);
