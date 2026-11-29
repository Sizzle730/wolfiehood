import type { Metadata } from "next";

export const metadata: Metadata = { title: 'Markets - Wolfiehood' };

export default function MarketsPage() {
    return (
        <main className="mx-auto w-full max-w-6xl px-4 py-6 text-gray-900">
            <h1 className="mb-4 text-2xl font-bold">Markets</h1>

            <p className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                No closing prices have been imported yet.
            </p>
        </main>
    );
}