import {Header} from "@/components/Header";
import {BottomNav} from "@/components/BottomNav";
import {AccountPanel} from "@/components/AccountPanel";
export default function AccountPage(){return <><Header/><main className="page-shell max-w-[780px]"><h1 className="page-title mb-5">Your account</h1><AccountPanel/></main><BottomNav active="account"/></>;}
