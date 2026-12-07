import type { Metadata, Viewport } from 'next';
import { Barlow, Barlow_Condensed, JetBrains_Mono } from 'next/font/google';
import './globals.css';

// Self-hosted by next/font: no request goes to Google from the browser.
const barlow = Barlow({ variable: '--font-text', subsets: ['latin'], weight: ['400', '500', '600'] });
const condensed = Barlow_Condensed({ variable: '--font-board', subsets: ['latin'], weight: ['500', '600', '700'] });
const mono = JetBrains_Mono({ variable: '--font-mono', subsets: ['latin'], weight: ['400', '500'] });

export const metadata: Metadata = {
  title: 'Sunday Shift',
  description: 'Type a meal prep request. A team of AI agents plans it, cooks it on paper, prices it, and checks it.',
};

export const viewport: Viewport = { themeColor: '#16181B', colorScheme: 'dark' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${barlow.variable} ${condensed.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
