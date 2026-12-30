import {Suspense} from "react";
import {Header} from "@/components/Header";
import {BottomNav} from "@/components/BottomNav";
import {MessagesPanel} from "@/components/CoordinationPanels";
export default function MessagesPage(){return <><Header/><main className="page-shell max-w-[1100px]"><h1 className="page-title mb-5">Messages</h1><Suspense fallback={<p>Loading messages…</p>}><MessagesPanel/></Suspense></main><BottomNav active="messages"/></>;}
