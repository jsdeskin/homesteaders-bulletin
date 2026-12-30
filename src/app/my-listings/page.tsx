import {Header} from "@/components/Header";
import {BottomNav} from "@/components/BottomNav";
import {MyListings} from "@/components/MyListings";
export default function ListingsPage(){return <><Header/><main className="page-shell max-w-[900px]"><h1 className="page-title mb-5">My listings</h1><MyListings/></main><BottomNav active="account"/></>;}
