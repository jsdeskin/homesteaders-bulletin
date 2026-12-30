import Link from "next/link";
const tabClass = "flex flex-col items-center gap-1 text-[11px] font-semibold";

export function BottomNav({active="explore"}:{active?:"explore"|"saved"|"post"|"messages"|"account"}) {
  const tab=(key:string)=>tabClass+" "+(active===key?"text-green-d":"text-muted");
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur lg:hidden">
      <div className="mx-auto grid max-w-md grid-cols-4 items-center px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
        <Link href="/" aria-current={active==="explore"?"page":undefined} className={tab("explore")}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 10.5 12 3l9 7.5" />
            <path d="M5 9.5V21h14V9.5" />
          </svg>
          Explore
        </Link>
        <Link href="/saved" aria-current={active==="saved"?"page":undefined} className={tab("saved")}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 21C5 14 3 10 5 7a4 4 0 0 1 7 0 4 4 0 0 1 7 0c2 3 0 7-7 14z" />
          </svg>
          Saved
        </Link>
        <Link href="/post" aria-current={active==="post"?"page":undefined} className={tab("post")}>
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sun text-white shadow-md">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </span>
          Post
        </Link>
        <Link href="/messages" aria-current={active==="messages"?"page":undefined} className={tab("messages")}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          Messages
        </Link>
      </div>
    </nav>
  );
}
