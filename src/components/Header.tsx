import Image from "next/image";

export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg">
      <div className="mx-auto flex max-w-6xl items-center gap-2.5 px-4 py-2.5 sm:px-6">
        <a href="/" className="shrink-0">
          <Image
            src="/brand/lockup.png"
            alt="The Homesteaders' Bulletin"
            width={1400}
            height={352}
            priority
            className="h-9 w-auto sm:h-12"
          />
        </a>

        {/* desktop nav */}
        <nav className="ml-6 hidden items-center gap-6 text-sm font-medium text-muted lg:flex">
          <a href="/" className="text-ink">Explore</a>
          <a href="/saved" className="hover:text-ink">Saved</a>
          <a href="/messages" className="hover:text-ink">Messages</a>
        </nav>

        <div className="ml-auto flex items-center gap-2.5">
          {/* location pill */}
          <button className="flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-ink">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--color-clay)" strokeWidth="2.2">
              <path d="M12 21s-7-5.2-7-11a7 7 0 0 1 14 0c0 5.8-7 11-7 11z" />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
            Wenatchee, WA
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>

          <a
            href="/post"
            className="hidden items-center rounded-full bg-clay px-4 py-2 text-sm font-bold text-white hover:bg-clay-d lg:inline-flex"
          >
            + Post
          </a>

          {/* avatar / sign in */}
          <a
            href="/signin"
            aria-label="Sign in"
            className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-panel text-muted"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
            </svg>
          </a>
        </div>
      </div>
    </header>
  );
}
