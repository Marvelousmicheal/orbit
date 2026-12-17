export function Logo({ href = "#/" }: { href?: string }) {
  return (
    <a href={href} className="brand" aria-label="Orbit home">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <circle cx="16" cy="5" r="4.2" className="brand-dot" />
      </svg>
      Orbit
    </a>
  );
}
