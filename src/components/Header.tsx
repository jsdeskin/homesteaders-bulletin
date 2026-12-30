import Link from "next/link";
import Image from "next/image";

export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-[1350px] items-center gap-2.5 px-4 py-2.5 sm:px-6">
        <Link href="/" className="shrink-0">
          <Image
            src="/brand/lockup.png"
            alt="The Homesteaders' Bulletin"
            width={1400}
            height={352}
            priority
            className="h-10 w-auto sm:h-12"
          />
        </Link>

        {/* desktop nav */}
        <nav className="ml-6 hidden items-center gap-6 text-sm font-medium text-muted lg:flex">
          <Link href="/" className="text-ink">Explore</Link>
          <Link href="/saved" className="hover:text-ink">Saved</Link>
          <Link href="/messages" className="hover:text-ink">Messages</Link>
        </nav>

        <div className="ml-auto flex items-center gap-2.5">
          <Link
            href="/post"
            className="hidden items-center rounded-full bg-green px-4 py-2 text-sm font-bold text-white hover:bg-green-d lg:inline-flex"
          >
            + Post
          </Link>

          {/* avatar / sign in */}
          <Link
            href="/account"
            aria-label="Your account"
            className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-panel text-muted"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
            </svg>
          </Link>
        </div>
      </div>
    </header>
  );
}
