import {Header} from "@/components/Header";
import {BottomNav} from "@/components/BottomNav";
import {ModerationPanel} from "@/components/ModerationPanel";
export default function ModerationPage(){return <><Header/><main className="page-shell max-w-[1000px]"><h1 className="page-title mb-5">Moderation</h1><ModerationPanel/></main><BottomNav active="account"/></>;}
