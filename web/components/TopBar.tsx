import Link from 'next/link';
import type { ReactNode } from 'react';
import Mark from './Mark';

export default function TopBar({ nav, right }: { nav?: { href: string; label: string }[]; right?: ReactNode }) {
  return (
    <header className="topbar">
      <div className="wrap">
        <Link href="/" className="wordmark">
          <Mark />
          Sunday Shift
        </Link>
        {nav && (
          <nav className="topnav" aria-label="Sections">
            {nav.map((n) => (
              <a key={n.href} href={n.href}>{n.label}</a>
            ))}
          </nav>
        )}
        {right}
      </div>
    </header>
  );
}
