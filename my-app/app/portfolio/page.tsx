import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import PortfolioScreen from '@/components/PortfolioScreen';
import { readPortfolio } from "@/lib/dal/portfolio";
import { parsePortfolioPaging } from "@/lib/portfolioPaging";
import { requireUser } from "@/lib/session";
import { searchStocks } from "@/lib/dal/market";

export const metadata: Metadata = { title: 'Portfolio - Wolfiehood' };
export const instant = false;

type PortfolioPageProps = {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function PortfolioPage({ searchParams }: PortfolioPageProps) {
    return  (
        <main className="w-full flex-1 bg-[#f2efed] px-4 py-5 text-gray-900 sm:px-6">
            <div className="mx-auto max-w-6xl">
                <Suspense fallback={<p role="status">Loading portfolio…</p>}>
                    <PortfolioContent searchParams={searchParams} />
                </Suspense>
            </div>
        </main>
    );
}

async function PortfolioContent({ searchParams }: PortfolioPageProps) {
    const viewer = await requireUser();
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(await searchParams)) {
        for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) {
            params.append(name, item);
        }
    }

    const paging = parsePortfolioPaging(params);
    if (!paging) {
        return (
            <>
                <h1 className="text-2xl font-semibold">My Portfolio</h1>
                <p role="alert" className="mt-2 text-red-800">Invalid trade history paging parameters.</p>
                <Link href="/portfolio" className="mt-2 inline-block text-red-800 underline">Reset trade history page</Link>
            </>
        );
    }

    const data = await readPortfolio(viewer.id, paging);
    if (!data) redirect('/login');

    return <PortfolioScreen data={data} />
}