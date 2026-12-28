import { Wordmark } from "./Seal";

export function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
        <a href="/" className="shrink-0">
          <Wordmark />
        </a>
        <nav className="ml-auto hidden items-center gap-6 text-sm font-medium text-muted md:flex">
          <a href="/" className="hover:text-ink">Browse</a>
          <a href="/wanted" className="hover:text-ink">Wanted</a>
          <a href="/drops" className="hover:text-ink">Drops</a>
          <a href="/signin" className="rounded-full bg-paper border border-line px-4 py-2 font-semibold text-ink hover:border-muted">
            Sign in
          </a>
        </nav>
        <a
          href="/post"
          className="ml-auto whitespace-nowrap rounded-full bg-clay px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-clay-d md:ml-0"
        >
          + Post an item
        </a>
      </div>
    </header>
  );
}
