import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { findStockIdentity } from '@/lib/dal/market';

type StockPageProps = { params: Promise<{ symbol: string }> };

export default function StockPage({ params }: StockPageProps) {
    return (
        <main className="mx-auto w-full max-w-6xl px-4 py-6 text-gray-900">
            <Suspense fallback={<p role="status">Loading security…</p>}>
                <StockHeading params={params} />
            </Suspense>
        </main>
    );
}

async function StockHeading({ params }: StockPageProps) {
    const { symbol } = await params;
    if (symbol.includes('\0')) notFound();

    const security = await findStockIdentity(symbol.toUpperCase());
    if (!security) notFound();

    return (
        <div className="space-y-2">
            <Link href="/markets" className="text-sm font-semibold text-red-800 hover:underline">
                Back to Markets
            </Link>
            <h1 className="text-2xl font-semibold">{security.symbol}</h1>
            <p className="text-stone-600">{security.companyName}</p>
        </div>
    );
}