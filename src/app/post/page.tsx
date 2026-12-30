import {Suspense} from "react";
import {connection} from "next/server";
import {pacificDay} from "@/lib/listing-draft";
import {Header} from "@/components/Header";
import {BottomNav} from "@/components/BottomNav";
import {PostListingForm} from "@/components/PostListingForm";
async function PostForm(){await connection();return <PostListingForm today={pacificDay()}/>;}
export default function PostPage(){return <><Header/><main className="page-shell max-w-[900px]"><h1 className="page-title">Post a listing</h1><p className="page-description mb-6">Share what you have, or let neighbors know what you need.</p><Suspense fallback={<p>Opening listing form…</p>}><PostForm/></Suspense></main><BottomNav active="post"/></>;}
