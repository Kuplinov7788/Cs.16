'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { uz } from '@/i18n/uz';
import { ControlsList } from './ControlsList';

export function MainMenu() {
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

        <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} className="mt-8">
          <Link
            href="/play"
            className="block rounded-sm border border-hud/60 bg-hud/10 px-5 py-4 text-center font-mono text-lg uppercase tracking-widest text-hud transition-colors hover:bg-hud/20"
          >
            {uz.menu.play}
          </Link>
        </motion.div>
        <p className="mt-2 text-center text-sm text-stone-400">{uz.menu.playHint}</p>

        <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} className="mt-6">
          <Link
            href="/play?mode=rounds"
            className="block rounded-sm border border-hud/60 bg-hud/10 px-5 py-4 text-center font-mono text-lg uppercase tracking-widest text-hud transition-colors hover:bg-hud/20"
          >
            {uz.menu.playRounds}
          </Link>
        </motion.div>
        <p className="mt-2 text-center text-sm text-stone-400">{uz.menu.playRoundsHint}</p>

        <div className="mt-8 border-t border-stone-800 pt-6">
          <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-stone-500">{uz.controls.title}</h2>
          <ControlsList />
        </div>
        <p className="mt-6 text-xs text-stone-500">{uz.menu.notYet}</p>
      </motion.div>
    </main>
  );
}
