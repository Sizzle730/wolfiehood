import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import InvestorsScreen from '@/components/InvestorsScreen';
import { searchInvestors } from '@/lib/dal/investors';
import { parseInvestorSearch } from '@/lib/investorSearch';

export const metadata: Metadata = { title: 'Investors - Wolfiehood' };

interface InvestorsPageProps {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default function InvestorsPage({ searchParams }: InvestorsPageProps) {
    return (
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 text-gray-900 sm:px-6">
            <h1 className="mb-5 text-2xl font-semibold tracking-tight">Investors</h1>
            <Suspense fallback={<p role="status">Loading investors…</p>}>
                <InvestorsContent searchParams={searchParams} />
            </Suspense>
        </main>
    );
}

async function InvestorsContent({ searchParams }: InvestorsPageProps) {
    const params = new URLSearchParams();
    for (const [name, values] of Object.entries(await searchParams)) {
        for (const value of [values].flat()) {
            if (value !== undefined) params.append(name, value);
        }
    }

    const options = parseInvestorSearch(params);
    if (!options) {
        return (
            <p role="alert">
                Invalid investor search, sort, or paging parameters.{' '}
                <Link href="/investors" className="font-semibold text-red-800 underline">
                    Clear search
                </Link>
            </p>
        );
    }

    return <InvestorsScreen options={options} results={await searchInvestors(options)} />;
}