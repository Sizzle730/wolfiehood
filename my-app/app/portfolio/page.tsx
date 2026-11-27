import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: 'Portfolio - Wolfiehood' };
export const instant = false;

export default function PortfolioPage() {
    return  (
        <main className="mx-auto grid max-w-6xl gap-4 px-4 py-6 text-gray-900">
            <h1 className="text-2xl font-bold">Portfolio</h1>
            <Suspense fallback={<p>Loading portfolio…</p>}>
                <PortfolioContent />
            </Suspense>
        </main>
    );
}

async function PortfolioContent() {
    const viewer = await requireUser();
    return (
        <p className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            Signed in as {viewer.username}.
        </p>
    );
}