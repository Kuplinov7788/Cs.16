import { describe, expect, it } from 'vitest';
import { DEFAULT_MAP_ID, MAP_IDS } from '@tactical/game-logic';
import { parsePlayParams, playHref } from './playParams';

describe('/play parameters (D-034, D-038)', () => {
  it('no parameters: free practice on the default map', () => {
    expect(parsePlayParams('')).toEqual({ ok: true, mode: 'training', mapId: DEFAULT_MAP_ID });
  });

  it('mode=rounds plays rounds; any other mode is practice', () => {
    expect(parsePlayParams('?mode=rounds')).toMatchObject({ ok: true, mode: 'rounds' });
    expect(parsePlayParams('?mode=ROUNDS')).toMatchObject({ ok: true, mode: 'training' });
    expect(parsePlayParams('?mode=x&debug=1')).toMatchObject({ ok: true, mode: 'training' });
  });

  it('map=<id> picks a registered map; an unknown, empty or inherited name is reported, not replaced', () => {
    for (const id of MAP_IDS) expect(parsePlayParams(`?map=${id}&mode=rounds`)).toEqual({ ok: true, mode: 'rounds', mapId: id });
    for (const bad of ['nope', '', '__proto__', 'toString', 'Training']) {
      expect(parsePlayParams(`?map=${encodeURIComponent(bad)}`)).toEqual({ ok: false, mode: 'training' });
    }
  });

  it('playHref builds the menu links and reads back the same choice', () => {
    expect(playHref('training', 'training')).toBe('/play?map=training');
    expect(playHref('training', 'rounds')).toBe('/play?mode=rounds&map=training');
    for (const id of MAP_IDS) {
      for (const mode of ['training', 'rounds'] as const) {
        expect(parsePlayParams(playHref(id, mode).slice('/play'.length))).toEqual({ ok: true, mode, mapId: id });
      }
    }
  });
});
