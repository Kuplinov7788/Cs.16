'use client';

import dynamic from 'next/dynamic';
import { uz } from '@/i18n/uz';

// WebGL, Rapier WASM and pointer lock only exist in the browser.
const GameShell = dynamic(() => import('./GameShell').then((m) => m.GameShell), {
  ssr: false,
  loading: () => (
    <div className="flex h-dvh items-center justify-center bg-black font-mono text-hud">{uz.overlay.loading}</div>
  ),
});

export function PlayClient() {
  return <GameShell />;
}
