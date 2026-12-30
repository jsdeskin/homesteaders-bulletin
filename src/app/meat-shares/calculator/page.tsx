import { MeatCalculator, WeightExplainer } from "@/components/MeatCalculator";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import Link from "next/link";

export const metadata = { title: "Meat share cost calculator | The Homesteaders’ Bulletin" };

export default function CalculatorPage() {
  return <>
    <Header />
    <main className="page-shell calculator-page">
      <Link className="back-link" href="/c/meat">← Meat Shares</Link>
      <h1 className="page-title mt-4">Meat share calculator</h1>
      <p className="page-description">Know what you’re budgeting for before you talk to the grower.</p>
      <WeightExplainer />
      <MeatCalculator />
    </main>
    <BottomNav />
  </>;
}
