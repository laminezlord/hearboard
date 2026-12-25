/** A chalk curve with two sound waves coming off it. */
export default function Logo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="10" fill="var(--board-deep)" stroke="var(--chalk)" strokeWidth="2" />
      <path d="M7 28 C 12 28, 13 12, 19 12 S 26 26, 31 22" fill="none" stroke="var(--curve)" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M30 12 q3 3 0 6" fill="none" stroke="var(--chalk)" strokeWidth="2" strokeLinecap="round" />
      <path d="M33.5 9.5 q5 5.5 0 11" fill="none" stroke="var(--chalk)" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
    </svg>
  );
}
