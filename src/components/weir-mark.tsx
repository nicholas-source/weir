/** The mark: a weir in section. Water held below the crest, the crest in the product's orange,
 *  the spill beyond. The same drawing as the favicon (src/app/icon.svg), in the page's tokens. */
export function WeirMark({ className, tile = false }: { className?: string; tile?: boolean }) {
  return (
    <svg viewBox={tile ? "0 0 64 64" : "6 18.5 52 37"} className={className} aria-hidden="true" focusable="false">
      {tile && <rect width="64" height="64" rx="14" fill="var(--color-river)" />}
      <g transform={tile ? "translate(0 -4)" : undefined}>
        <path d="M8 31C14 29.5 20 32.5 26 31S31.5 29.5 34 31V54H8Z" fill="var(--color-water)" />
        <path d="M34 54V23H43C47.5 23 50 29 51.3 37.5C52.5 45 54.2 50.5 56 54Z" fill="var(--color-foam)" />
        <path d="M33 22.5H45.5" stroke="var(--color-crest)" strokeWidth="5" strokeLinecap="round" />
      </g>
    </svg>
  );
}
