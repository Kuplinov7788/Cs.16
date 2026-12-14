import type { Metadata } from 'next';
import { PlayClient } from '@/components/game/PlayClient';

export const metadata: Metadata = {
  title: "TACTICAL FPS — mashg'ulot maydoni",
};

export default function PlayPage() {
  return <PlayClient />;
}
