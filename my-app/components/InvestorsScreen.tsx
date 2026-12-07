import Link from 'next/link';
import InvestorSearchControls from '@/components/InvestorSearchControls';
import OwnerBadge from '@/components/OwnerBadge';
import { investorsHref, type InvestorSearchOptions } from '@/lib/investorSearch';
import type { InvestorSearchPage } from '@/lib/investorTypes';
import { STARTING_CASH } from '@/lib/tradingRules';

const dollars = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    signDisplay: 'exceptZero',
});
const count = new Intl.NumberFormat('en-US');

const pageLink = 'rounded-md border border-stone-300 px-3 py-1.5';
const card = 'rounded-xl border border-stone-200 bg-white p-4 shadow-sm';

export default function InvestorsScreen({
    options, results,
}: { options: InvestorSearchOptions; results: InvestorSearchPage }) {
    const { rows, total, page, pageSize } = results;
    const lastPage = Math.max(1, Math.ceil(total / pageSize));
    const showRank = options.q === null && options.sort === 'totalReturn' && options.direction === 'descending';

    return (
        <div className="space-y-4">
            <InvestorSearchControls key={investorsHref({ ...options, page: 1 })} options={options} />

            {rows.length > 0 ? (
                <ul aria-label="Investor results" className="grid gap-3 md:grid-cols-2">
                    {rows.map(({ id, username, avatarUrl, publishedListCount, totalReturn }, index) => {
                        const gain = totalReturn === undefined ? undefined : totalReturn * STARTING_CASH;
                        const color = gain === undefined || gain === 0 ? 'text-stone-600'
                            : gain > 0 ? 'text-green-800' : 'text-red-800';

                        return (
                            <li key={id}>
                                <Link
                                    href={`/investors/${id}`}
                                    className={`${card} flex h-full items-center justify-between gap-3 hover:border-red-800 focus-visible:outline-red-800`}
                                >
                                    <div className="min-w-0 break-words font-semibold [&_img]:size-10 [&_img]:shrink-0 [&_div>span:first-child]:size-10 [&_div>span:first-child]:shrink-0">
                                        <OwnerBadge username={username} avatarUrl={avatarUrl} />
                                    </div>
                                    <div className="shrink-0 space-y-1 text-right text-sm tabular-nums">
                                        <p className={`font-semibold ${color}`}>
                                            <span className="sr-only">Total return </span>
                                            {gain === undefined ? 'Private' : dollars.format(gain)}
                                        </p>
                                        <p className="text-stone-600">
                                            {count.format(publishedListCount)} published {publishedListCount === 1 ? 'list' : 'lists'}
                                        </p>
                                        {showRank && gain !== undefined && (
                                            <p className="text-xs text-stone-600">
                                                Rank {count.format((page - 1) * pageSize + index + 1)}
                                            </p>
                                        )}
                                    </div>
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <p className={`${card} text-sm text-stone-600`}>
                    {total === 0 ? 'No investors found.' : 'This page has no results.'}
                </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p role="status" className="text-stone-600">
                    {count.format(total)} {total === 1 ? 'result' : 'results'}
                </p>
                <nav aria-label="Investor pages" className="flex items-center gap-2">
                    {page > 1 ? (
                        <Link
                            className={`${pageLink} bg-white`}
                            href={investorsHref({ ...options, page: Math.min(page - 1, lastPage) })}
                        >
                            Previous
                        </Link>
                    ) : (
                        <span className={`${pageLink} text-stone-500`} aria-disabled="true">Previous</span>
                    )}
                    <span>{page <= lastPage ? `Page ${page} of ${lastPage}` : `Page ${page} is out of range`}</span>
                    {page < lastPage ? (
                        <Link className={`${pageLink} bg-white`} href={investorsHref({ ...options, page: page + 1 })}>
                            Next
                        </Link>
                    ) : (
                        <span className={`${pageLink} text-stone-500`} aria-disabled="true">Next</span>
                    )}
                </nav>
            </div>
        </div>
    );
}