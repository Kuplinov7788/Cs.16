import { describe, expect, it } from 'vitest';
import { CollisionGroups, CollisionLayer, groupsInteract, interactionGroups, layerMask } from '../src/index.ts';

describe('collision groups', () => {
  it('packs memberships in the high and filter in the low 16 bits', () => {
    const g = interactionGroups(['PLAYER'], ['WORLD', 'PLAYER']);
    expect(g >>> 16).toBe(1 << CollisionLayer.PLAYER);
    expect(g & 0xffff).toBe(layerMask(['WORLD', 'PLAYER']));
    expect(g).toBeGreaterThanOrEqual(0); // unsigned
  });

  it('matches the intended interaction matrix', () => {
    const G = CollisionGroups;
    expect(groupsInteract(G.player, G.world)).toBe(true);
    expect(groupsInteract(G.player, G.player)).toBe(true);
    expect(groupsInteract(G.projectile, G.world)).toBe(true);
    expect(groupsInteract(G.projectile, G.player)).toBe(false); // grenades pass through movement capsules
    expect(groupsInteract(G.bulletQuery, G.world)).toBe(true);
    expect(groupsInteract(G.bulletQuery, G.hitbox)).toBe(true);
    expect(groupsInteract(G.bulletQuery, G.player)).toBe(false); // bullets hit hitboxes, not capsules
    expect(groupsInteract(G.bulletQuery, G.projectile)).toBe(false);
    expect(groupsInteract(G.trigger, G.player)).toBe(true);
    expect(groupsInteract(G.trigger, G.world)).toBe(false);
    expect(groupsInteract(G.worldQuery, G.world)).toBe(true);
    expect(groupsInteract(G.worldQuery, G.player)).toBe(false);
    expect(groupsInteract(G.debris, G.player)).toBe(false);
    expect(groupsInteract(G.playerClip, G.player)).toBe(true); // blocks players
    expect(groupsInteract(G.bulletQuery, G.playerClip)).toBe(false); // bullets pass through
    expect(groupsInteract(G.projectile, G.playerClip)).toBe(false);
    expect(groupsInteract(G.worldQuery, G.playerClip)).toBe(false);
  });
});
