'use client';

import Link from 'next/link';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { DEFAULT_MAP_ID, MAP_IDS, getMapDefinition, supportsRounds, type MapId } from '@tactical/game-logic';
import { playHref } from '@/game/runtime/playParams';
import { uz } from '@/i18n/uz';
import { ControlsList } from './ControlsList';

const MODE_LINK =
  'block rounded-sm border border-hud/60 bg-hud/10 px-5 py-4 text-center font-mono text-lg uppercase tracking-widest text-hud transition-colors hover:bg-hud/20';

export function MainMenu() {
  // The map both mode links start (D-038): every registered map is listed, the rounds link only where rounds work.
  const [mapId, setMapId] = useState<MapId>(DEFAULT_MAP_ID);
  const roundsOnMap = supportsRounds(getMapDefinition(mapId));
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_top,#3b2f1c_0%,#0b0b0c_65%)] p-6">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="w-full max-w-lg rounded-sm border border-stone-700/70 bg-black/60 p-8 shadow-2xl backdrop-blur"
      >
        <h1 className="font-mono text-4xl font-bold tracking-[0.3em] text-hud">{uz.appTitle}</h1>
        <p className="mt-2 text-stone-300">{uz.appSubtitle}</p>
        <p className="mt-1 font-mono text-xs text-stone-500">{uz.menu.version}</p>

        <section className="mt-8" data-testid="map-choice">
          <h2 className="mb-2 font-mono text-xs uppercase tracking-widest text-stone-500">{uz.menu.map}</h2>
          <div className="flex flex-wrap gap-2" role="group" aria-label={uz.menu.map}>
            {MAP_IDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === mapId}
                onClick={() => setMapId(id)}
                data-testid={`map-${id}`}
                className={`rounded-sm border px-3 py-1 font-mono text-sm ${
                  id === mapId ? 'border-hud text-hud' : 'border-stone-700 text-stone-300 hover:bg-stone-800'
                }`}
              >
                {uz.maps[id].name}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-stone-400" data-testid="map-hint">
            {uz.maps[mapId].hint}
          </p>
        </section>

        <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} className="mt-6">
          <Link href={playHref(mapId, 'training')} className={MODE_LINK}>
            {uz.menu.play}
          </Link>
        </motion.div>
        <p className="mt-2 text-center text-sm text-stone-400">{uz.menu.playHint}</p>

        {roundsOnMap && (
          <>
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} className="mt-6">
              <Link href={playHref(mapId, 'rounds')} className={MODE_LINK}>
                {uz.menu.playRounds}
              </Link>
            </motion.div>
            <p className="mt-2 text-center text-sm text-stone-400">{uz.menu.playRoundsHint}</p>
          </>
        )}

        <div className="mt-8 border-t border-stone-800 pt-6">
          <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-stone-500">{uz.controls.title}</h2>
          <ControlsList />
        </div>
        <p className="mt-6 text-xs text-stone-500">{uz.menu.notYet}</p>
      </motion.div>
    </main>
  );
}
