import NotFound from "@/app/not-found";
import InvestorProfileHeader from "@/components/InvestorProfileHeader";
import PublicPortfolioPanel from "@/components/PublicPortfolioPanel";
import PublishedListsGrid from "@/components/PublishedListGrid";
import { readPublicProfile } from "@/lib/dal/investors";
import { UUID_PATTERN } from "@/lib/definitions";
import { getViewer } from "@/lib/session";
import { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: 'Investor - Wolfiehood' };

interface InvestorPageProps {
    params: Promise<{ id: string }>;
}

export default function InvestorPage({ params }: InvestorPageProps) {
    return (
        <main className="px-4 py-6">
            <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
                <p className="text-xl font-bold">Investor</p>
                <Suspense fallback={<InvestorSkeleton />}>
                    <InvestorContent params={params} />
                </Suspense>
            </div>
        </main>
    );
}

async function InvestorContent({ params }: InvestorPageProps) {
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
        NotFound();
    }

    const viewer = await getViewer();
    const viewerId = viewer === null ? null : viewer.id;
    const profile = await readPublicProfile(id, viewerId);
    
    if (profile === null) {
        NotFound();
        return;
    }

    const portfolio = profile.portfolio;

    return (
        <>
        <InvestorProfileHeader 
            username={profile.username}
            avatarUrl={profile.avatarUrl}
            totalReturn={portfolio === undefined ? null : portfolio.totalReturn} />
        
        {portfolio !== undefined && <PublicPortfolioPanel holdings={portfolio.holdings} />}

        <PublishedListsGrid publishedLists={profile.publishedLists} />
        </>
    );
}

function InvestorSkeleton() {
    const placeholderCards = [1, 2, 3, 4];

    return (
        <div className="flex flex-col gap-8" aria-busy="true">
            <div className="flex items-center justify-center gap-5">
                <div className="h-20 w-20 animate-pulse rounded-full bg-gray-300"/>
                <div className="h-7 w-40 animate-pulse rounded-md bg-gray-300"/>
            </div>
            <ul className="grid gap-3 md:grid-cols-2">
                {placeholderCards.map((number) => (
                    <li key={number} className="h-28 animate-pulse rounded-card bg-sbu-white shadow-card"/>
                ))}
            </ul>
            <p className="sr-only">Loading investor...</p>
        </div>
    )
}