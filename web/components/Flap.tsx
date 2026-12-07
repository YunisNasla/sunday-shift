'use client';
import { useEffect, useRef, useState } from 'react';

const DRUM = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-';
const TICK_MS = 42;

// A split-flap readout. On change, each cell steps forward through the drum until it lands,
// left to right. No easing: every frame is a whole character. Reduced motion swaps instantly.
export default function Flap({ text, width, tone }: { text: string; width: number; tone?: 'live' | 'ok' | 'bad' | 'dim' }) {
  const target = text.toUpperCase().padEnd(width).slice(0, width);
  const [shown, setShown] = useState(target);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      setShown(target);
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(target);
      return;
    }
    let frame = 0;
    const id = setInterval(() => {
      frame++;
      setShown((prev) => {
        const next = [...prev].map((c, i) => {
          if (c === target[i]) return c;
          if (frame > 6 + i * 2) return target[i]; // each cell lands a little after the one before
          const at = DRUM.indexOf(c);
          return DRUM[(at + 1) % DRUM.length];
        });
        const out = next.join('');
        if (out === target) clearInterval(id);
        return out;
      });
    }, TICK_MS);
    return () => clearInterval(id);
  }, [target]);

  return (
    <span className="flap" data-tone={tone}>
      <span className="sr-only">{text}</span>
      {[...shown].map((c, i) => (
        <span className="flap-cell" aria-hidden key={i}>{c}</span>
      ))}
    </span>
  );
}
