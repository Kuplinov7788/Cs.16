'use client';

import { uz } from '@/i18n/uz';
import { useHudStore } from '@/stores/hudStore';
import { Crosshair } from './Crosshair';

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
      <div className="absolute bottom-6 left-6 min-w-56 rounded-sm bg-black/35 px-4 py-3 text-sm">
        <SpeedRow />
        <StanceRow />
        <SurfaceRow />
      </div>
      <Fps />
      <div className="absolute left-4 top-3 text-xs text-hud-dim">{uz.hud.pauseHint}</div>
    </div>
  );
}
