import TrendingTable from "@/components/TrendingTable";
import { rankTrending } from "@/lib/dal/lists";
import { TRENDING_LIMIT } from "@/lib/trendingTypes";
import { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata: Metadata = { title: 'Trending - Wolfiehood' };

export default function TrendingPage() {
    return (
        <main className="px-4 py-6">
            <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
                <h1 className="text-2xl font-semibold">Trending</h1>
                <Suspense fallback={<TrendingSkeleton />}>
                    <TrendingContent />
                </Suspense>

                <HowTheScoreWorks />
            </div>
        </main>
    );
}

async function TrendingContent() {
    await connection();
    const rows = await rankTrending(TRENDING_LIMIT);
    return <TrendingTable rows={rows} />;
}

function HowTheScoreWorks() {
    return (
        <section className="mx-auto flex w-full max-w-2xl flex-col gap-3 rounded-lg bg-white px-8 py-5 text-sm shadow-lg">
            <h2 className="text-center text-base font-semibold">How the Score Works</h2>
            <p className="text-gray-800">The score of each stock is calculated by finding the sum of every user&rsquo;s current opinion of it. 
                Strong Buy is 2, Buy is 1, Hold is 0, Sell is -1, and Strong Sell is -2. 
                The user&rsquo;s current opinion of a stock comes from their most recently published list that contains that stock.</p>
        </section>
    );
}

function TrendingSkeleton() {
    const placeholderRows = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

    return (
        <section>
            {placeholderRows.map((number) => (
                <div key={number} className="h-7 animate-pulse rounded-md bg-gray-100" aria-busy={true}></div>
            ))}
            <p className="sr-only">Loading the ranking...</p>
        </section>
    );
}