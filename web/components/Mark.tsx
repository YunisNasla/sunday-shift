// The wordmark: two flap cells reading "SS", hinge line through the middle.
export default function Mark() {
  return (
    <svg width="30" height="22" viewBox="0 0 30 22" aria-hidden="true">
      <rect x="0" y="0" width="14" height="22" rx="1.5" fill="#26292e" />
      <rect x="16" y="0" width="14" height="22" rx="1.5" fill="#26292e" />
      <g fill="#f4f1ea" fontFamily="var(--font-board-stack)" fontWeight="700" fontSize="17" textAnchor="middle">
        <text x="7" y="17">S</text>
        <text x="23" y="17">S</text>
      </g>
      <rect x="0" y="10.5" width="30" height="1" fill="#16181b" />
    </svg>
  );
}
