export function Seal({ size = 40 }: { size?: number }) {
  const inner = Math.round(size * 0.58);
  return (
    <span
      className="inline-flex items-center justify-center rounded-full bg-green text-white shrink-0"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg
        width={inner}
        height={inner}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="8" r="3" />
        <path d="M12 11c0 5-4 7-4 7M12 11c0 5 4 7 4 7M12 11v9" />
        <path d="M5 21h14" />
      </svg>
    </span>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <Seal size={40} />
      <span className="leading-none">
        <span className="block text-[11px] font-bold tracking-[0.12em] text-muted">
          THE HOMESTEADERS&rsquo;
        </span>
        <span className="block font-serif text-[22px] text-ink -mt-0.5">
          Bulletin
        </span>
      </span>
    </span>
  );
}
