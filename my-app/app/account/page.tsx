import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import EditAccountForm from "@/components/EditAccountForm";
import { getAccountDetails } from "@/lib/dal/accounts";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: 'Edit Account - Wolfiehood' };
export const instant = false;

interface AccountPageProps {
  searchParams: Promise<{ returnTo?: string }>;
}

export default function EditAccountPage({ searchParams }: AccountPageProps) {
    return (
        <Suspense fallback={null}>
            <EditAccountContent searchParams={searchParams} />
        </Suspense>
    );
}

async function EditAccountContent({ searchParams }: AccountPageProps) {
    const viewer = await requireUser();
    const account = await getAccountDetails(viewer.id);
    if (!account) redirect('/login');

    const { returnTo } = await searchParams;
    const avatarUrl = account.avatar_type === null ? null : `/api/users/${account.id}/avatar`;

    return (
        <main className="px-4 py-6
                         bg-[#100305]
                         bg-[radial-gradient(ellipse_at_50%_28%,#651323_0%,#2e0811_45%,#100305_80%)]">
            <div className="mx-auto w-full max-w-md">
                <EditAccountForm
                    initialAccount={{
                        email: account.email,
                        username: account.username,
                        sharePortfolio: account.share_portfolio,
                        avatarUrl,
                    }}
                    returnTo={getReturnPath(returnTo)}
                />
            </div>
        </main>
    );
}

function getReturnPath(returnTo: string | string[] | undefined): string {
    const fallback = '/portfolio';
    const base = 'https://wolfiehood.invalid';
    if (typeof returnTo !== 'string' || !returnTo.startsWith('/') || returnTo.startsWith('//')) return fallback;

    try {
        const destination = new URL(returnTo, base);
        if (destination.origin !== base || destination.pathname.startsWith('//')) return fallback;

        return `${destination.pathname}${destination.search}${destination.hash}`;
    } catch {
        return fallback;
    }
}