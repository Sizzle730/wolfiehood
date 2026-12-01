import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import MarketOverview, { MarketsHeading } from '@/components/MarketOverview';
import { readOverview } from '@/lib/dal/market';

export const metadata: Metadata = { title: 'Markets - Wolfiehood' };

export default function MarketsPage() {
    return (
        <main className="w-full flex-1 bg-[#f2efed] text-gray-900">
            <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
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
            </div>
        </main>
    );
}

async function MarketOverviewContent() {
    await connection();
    return <MarketOverview data={await readOverview()} />;
}