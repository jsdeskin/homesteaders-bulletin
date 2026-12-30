import {Header} from "@/components/Header";
import {BottomNav} from "@/components/BottomNav";
import {SavedPanel} from "@/components/CoordinationPanels";
export default function SavedPage(){return <><Header/><main className="page-shell max-w-[900px]"><h1 className="page-title mb-5">Saved listings</h1><SavedPanel/></main><BottomNav active="saved"/></>;}
