import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import './globals.css';

export const metadata: Metadata = {
  title: 'TACTICAL FPS — prototip',
  description: 'Brauzer uchun taktik shooter prototipi',
};

export const viewport: Viewport = {
  themeColor: '#0b0b0c',
};

/**
 * Every page renders per request: the nonce of the Content Security Policy (src/proxy.ts) is new for each
 * request, and Next.js can only put it on its scripts while rendering (BR-015, D-032).
 */
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  return (
    <html lang="uz">
      <body className="antialiased">{children}</body>
    </html>
  );
}
