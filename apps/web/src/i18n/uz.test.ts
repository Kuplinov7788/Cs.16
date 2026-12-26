import { describe, expect, it } from 'vitest';
import { MAPS, MAP_IDS } from '@tactical/game-logic';
import { BUY_CATEGORY_IDS } from '@tactical/shared';
import { uz } from './uz';

describe('UI strings for the maps (D-038, TASK 014)', () => {
  it('every map has a name and a description; names differ', () => {
    for (const id of MAP_IDS) {
      expect(uz.maps[id].name.length, id).toBeGreaterThan(0);
      expect(uz.maps[id].hint.length, id).toBeGreaterThan(0);
    }
    expect(new Set(MAP_IDS.map((id) => uz.maps[id].name)).size).toBe(MAP_IDS.length);
  });

  it('every target of every map has its own name for the HUD, the kill feed and the scoreboard', () => {
    const ids = Object.values(MAPS).flatMap((map) => (map.targets ?? []).map((t) => t.id));
    expect(new Set(ids).size).toBe(ids.length); // names are looked up by id alone
    for (const id of ids) expect(uz.hud.targetNames[id], id).toBeTruthy();
  });
});

describe('UI strings for the buy menu (D-042)', () => {
  it('every category has its own name', () => {
    for (const id of BUY_CATEGORY_IDS) expect(uz.economy.categories[id].length, id).toBeGreaterThan(0);
    expect(new Set(BUY_CATEGORY_IDS.map((id) => uz.economy.categories[id])).size).toBe(BUY_CATEGORY_IDS.length);
  });
});
