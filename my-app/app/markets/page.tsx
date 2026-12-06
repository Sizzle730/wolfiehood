import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';
import MarketOverview, { MarketsHeading } from '@/components/MarketOverview';
import StockSearchPanel from '@/components/StockSearchPanel';
import { readOverview, readStockSectors, searchStocks } from '@/lib/dal/market';
import { marketSearchHref, parseStockSearch, StockSearchInputError } from '@/lib/stockSearch';

export const metadata: Metadata = { title: 'Markets - Wolfiehood' };

type MarketsProps = {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function MarketsPage({ searchParams }: MarketsProps) {
    return (
        <main className="w-full flex-1 bg-[#f2efed] text-gray-900">
            <div className="mx-auto max-w-6xl space-y-4 px-4 py-5 sm:px-6">
                <Suspense
                    fallback={
                        <div className="space-y-4">
                            <MarketsHeading />
                            <p role="status">Loading market overview…</p>
                        </div>
                    }
                >
                    <MarketOverviewContent />
                </Suspense>

                <Suspense fallback={<p role="status">Loading stock results…</p>}>
                    <StockSearchContent searchParams={searchParams} />
                </Suspense>
            </div>
        </main>
    );
}

async function MarketOverviewContent() {
    await connection();
    return <MarketOverview data={await readOverview()} />;
}

async function StockSearchContent({ searchParams }: MarketsProps) {
    const params = new URLSearchParams();

    for (const [name, value] of Object.entries(await searchParams)) {
        if (typeof value === 'string') params.append(name, value);
        else if (Array.isArray(value)) value.forEach((item) => params.append(name, item));
    }

    let options;
    try {
        options = parseStockSearch(params);
    } catch (error) {
        if (!(error instanceof StockSearchInputError)) throw error;
        return (
            <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
                <h2 className="mb-2 text-sm font-semibold">Find Stocks</h2>
                <p role="alert" className="text-sm text-red-900">{error.message}</p>
                <Link href="/markets" className="mt-2 inline-block text-sm text-red-800 underline">
                    Clear filters
                </Link>
            </section>
        );
    }

    const [results, sectors] = await Promise.all([
        searchStocks(options),
        readStockSectors(),
    ]);
    return (
        <StockSearchPanel
            key={marketSearchHref(options)}
            options={options}
            results={results}
            sectors={sectors}
        />
    );
}