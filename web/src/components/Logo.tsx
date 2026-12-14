export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <circle cx="13" cy="14" r="9" fill="var(--haem)" />
      <circle cx="20" cy="19" r="8" fill="var(--eosin)" fillOpacity="0.85" />
    </svg>
  );
}
