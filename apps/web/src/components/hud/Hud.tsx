'use client';

import { uz } from '@/i18n/uz';
import { useHudStore } from '@/stores/hudStore';
import { Crosshair } from './Crosshair';
import { KillFeed } from './KillFeed';
import { BombPanel } from './BombPanel';
import { RoundPanel } from './RoundPanel';
import { BuyMenu, MoneyPanel } from './EconomyPanel';
import { ScoreboardPanel } from './ScoreboardPanel';

// Each field subscribes to a single primitive, so a 10 Hz HUD update re-renders only what changed.

function Row({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <div className="flex justify-between gap-6">
      <span className="text-hud-dim">{label}</span>
      <span data-testid={testId}>{value}</span>
    </div>
  );
}

function SpeedRow() {
  const speed = useHudStore((s) => s.hud.speed);
  return <Row label={uz.hud.speed} value={`${speed.toFixed(1)} m/s`} testId="hud-speed" />;
}

function StanceRow() {
  const stance = useHudStore((s) => s.hud.stance);
  const grounded = useHudStore((s) => s.hud.grounded);
  const value = `${stance === 'crouching' ? uz.hud.crouching : uz.hud.standing} · ${grounded ? uz.hud.grounded : uz.hud.airborne}`;
  return <Row label={uz.hud.stance} value={value} testId="hud-stance" />;
}

function SurfaceRow() {
  const surface = useHudStore((s) => s.hud.surface);
  return <Row label={uz.hud.surface} value={surface ? uz.hud.surfaces[surface] : '—'} testId="hud-surface" />;
}

function LastHitRow() {
  const damage = useHudStore((s) => s.hud.lastHitDamage);
  const distance = useHudStore((s) => s.hud.lastHitDistance);
  const zone = useHudStore((s) => s.hud.lastHitZone);
  const value =
    damage === null || distance === null || zone === null
      ? '—'
      : `${damage} · ${uz.hud.zones[zone]} · ${distance.toFixed(1)} m`;
  return <Row label={uz.hud.lastHit} value={value} testId="hud-last-hit" />;
}

/** Live health and armor of the last target hit (it refills when the target stands up again). */
function TargetRow() {
  const id = useHudStore((s) => s.hud.lastTargetId);
  const health = useHudStore((s) => s.hud.lastTargetHealth);
  const armor = useHudStore((s) => s.hud.lastTargetArmor);
  let value = '—';
  if (id !== null && health !== null && armor !== null) {
    const name = uz.hud.targetNames[id] ?? uz.hud.unknownTarget;
    value =
      health === 0
        ? `${name} · ${uz.hud.targetDown}`
        : `${name} · ${health} ${uz.hud.healthUnit} · ${armor} ${uz.hud.armorUnit}`;
  }
  return <Row label={uz.hud.target} value={value} testId="hud-target" />;
}

/** Active weapon and ammo: "magazine / reserve", or the reload notice. */
function AmmoPanel() {
  const name = useHudStore((s) => s.hud.weaponName);
  const slot = useHudStore((s) => s.hud.weaponSlot);
  const magazine = useHudStore((s) => s.hud.magazine);
  const reserve = useHudStore((s) => s.hud.reserve);
  const reloading = useHudStore((s) => s.hud.reloading);
  const usesAmmo = useHudStore((s) => s.hud.usesAmmo);
  const grenadeCount = useHudStore((s) => s.hud.grenadeCount);
  const burstShots = useHudStore((s) => s.hud.burstShots);
  return (
    <div className="absolute bottom-6 right-6 min-w-44 rounded-sm bg-black/35 px-4 py-3 text-right" data-testid="hud-weapon">
      <div className="text-xs text-hud-dim" data-testid="hud-weapon-name">
        {name ? `${slot ?? ''} · ${name}` : uz.hud.noWeapon}
      </div>
      {name && usesAmmo && (
        <div className="mt-1 text-3xl leading-none tabular-nums">
          <span data-testid="hud-magazine" className={magazine === 0 ? 'text-red-400' : undefined}>
            {magazine}
          </span>
          <span className="text-lg text-hud-dim">
            {' / '}
            <span data-testid="hud-reserve">{reserve}</span>
          </span>
          {burstShots !== null && (
            <span className="ml-2 text-lg text-hud-dim" data-testid="hud-burst" title={uz.hud.burst(burstShots)}>
              ×{burstShots}
            </span>
          )}
        </div>
      )}
      {name && grenadeCount !== null && (
        <div className="mt-1 text-3xl leading-none tabular-nums" data-testid="hud-grenade-count">
          ×{grenadeCount}
        </div>
      )}
      <div className="mt-1 h-4 text-xs text-hud-dim" data-testid="hud-reloading">
        {reloading ? uz.hud.reloading : ''}
      </div>
    </div>
  );
}

function Fps() {
  const fps = useHudStore((s) => s.hud.fps);
  return (
    <div className="absolute right-4 top-3 text-xs text-hud-dim" data-testid="hud-fps">
      {fps} FPS
    </div>
  );
}

export function Hud() {
  return (
    <div className="pointer-events-none absolute inset-0 select-none font-mono text-hud" data-testid="hud">
      <Crosshair />
      <div className="absolute bottom-6 left-6 flex flex-col items-start gap-2">
        <MoneyPanel />
        <div className="min-w-56 rounded-sm bg-black/35 px-4 py-3 text-sm">
          <SpeedRow />
          <StanceRow />
          <SurfaceRow />
          <LastHitRow />
          <TargetRow />
        </div>
      </div>
      <AmmoPanel />
      <Fps />
      <KillFeed />
      <RoundPanel />
      <BombPanel />
      <BuyMenu />
      <ScoreboardPanel />
      <div className="absolute left-4 top-3 text-xs text-hud-dim">{uz.hud.pauseHint}</div>
    </div>
  );
}
