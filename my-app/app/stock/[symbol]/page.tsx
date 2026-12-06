import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import StockDetails from '@/components/StockDetails';
import { readStockDetail } from '@/lib/dal/market';

export const metadata: Metadata = { title: 'Stock Details - Wolfiehood '};

type StockPageProps = { params: Promise<{ symbol: string }> };
const pageClass = 'w-full flex-1 bg-[#f2efed] px-4 py-5 text-gray-900 sm:px-6';

export default function StockPage({ params }: StockPageProps) {
    return (
        <Suspense fallback={
            <main className={pageClass}>
                <p role="status" className="mx-auto max-w-6xl">Loading security…</p>
            </main>
        }>
            <StockContent params={params} />
        </Suspense>
    );
}


async function StockContent({ params }: StockPageProps) {
    const { symbol } = await params;
    const stock = await readStockDetail(symbol);
    if (!stock) notFound();

    return (
        <main className={pageClass}>
            <StockDetails stock={stock} />
        </main>
    );
}