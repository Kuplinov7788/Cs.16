import { uz } from '@/i18n/uz';

const ROWS: ReadonlyArray<readonly [string, string]> = [
  ['W A S D', uz.controls.move],
  [uz.controls.mouse, uz.controls.look],
  ['Shift', uz.controls.sprint],
  ['Ctrl / C', uz.controls.crouch],
  ['Space', uz.controls.jump],
  [uz.controls.fireKey, uz.controls.fire],
  [uz.controls.scopeKey, uz.controls.scope],
  ['R', uz.controls.reload],
  ['1 / 2 / 3 / 4 / 5', uz.controls.weaponSelect],
  [uz.controls.grenadeKey, uz.controls.grenade],
  [`5 · ${uz.controls.fireKey}`, uz.controls.plant],
  ['G', uz.controls.drop],
  ['Q', uz.controls.lastWeapon],
  ['B', uz.controls.buyMenu],
  ['Tab', uz.controls.scoreboard],
  ['Esc', uz.controls.menu],
];

export function ControlsList() {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-sm">
      {ROWS.map(([keys, label]) => (
        <div key={keys} className="contents">
          <dt className="text-hud">{keys}</dt>
          <dd className="text-stone-300">{label}</dd>
        </div>
      ))}
    </dl>
  );
}
