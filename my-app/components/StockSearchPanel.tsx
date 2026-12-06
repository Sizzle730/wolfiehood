'use client';

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type SubmitEvent } from "react";
import { Change, formatClose } from "@/components/MarketOverview";
import type { StockSearchOptions, StockSearchPage } from "@/lib/marketTypes";
import { marketSearchHref, parseStockSearch } from "@/lib/stockSearch";

const sortChoices = [
    ['symbol:asc', 'Symbol (A-Z)'],
    ['symbol:desc', 'Symbol (Z-A)'],
    ['name:asc', 'Name (A-Z)'],
    ['name:desc', 'Name (Z-A)'],
    ['price:desc', 'Price (high to low)'],
    ['price:asc', 'Price (low to high)'],
    ['dayChangePercent:desc', 'Day change (high to low)'],
    ['dayChangePercent:asc', 'Day change (low to high)'],
    ['volume:desc', 'Volume (high to low)'],
    ['volume:asc', 'Volume (low to high)'],
] as const;
const control =
    'h-9 min-w-0 rounded-md border border-stone-300 bg-white px-2 text-sm ' +
    'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-red-800 ' +
    '@min-[44rem]:h-8 @min-[44rem]:text-xs';
const dropdown = `${control} block w-full appearance-none overflow-hidden text-clip whitespace-nowrap pr-[18px]`;
const dropdownArrow =
    'pointer-events-none absolute right-3 top-1/2 size-2 ' +
    '-translate-y-3/4 rotate-45 border-b-2 border-r-2 border-current';
const dropdownFade = 'pointer-events-none absolute inset-y-px right-[18px] w-5 bg-linear-to-r from-white/0 to-white';
const filterButton =
    'inline-flex h-9 items-center justify-center whitespace-nowrap rounded-md px-2.5 ' +
    'text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-1 ' +
    'focus-visible:outline-red-800 @min-[44rem]:h-8 @min-[44rem]:text-xs';
const outlineButton = 'rounded-md border border-stone-300 px-2.5 py-1.5 text-sm hover:bg-stone-50';
const countFormat = new Intl.NumberFormat('en-US');
const volumeFormat = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export default function StockSearchPanel({ options, results, sectors }: { options: StockSearchOptions, results: StockSearchPage, sectors: string[] }) {
    const router = useRouter();
    const [error, setError] = useState('');
    const [pending, startTransition] = useTransition();
    const { rows, total, page, pageSize } = results;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const selects = [
        {
            name: 'index',
            label: 'Index',
            value: options.index,
            initial: 'All indexes',
            choices: [['SP500', 'S&P 500'], ['DOW30', 'Dow 30'], ['NASDAQ', 'NASDAQ']],
        },
        {
            name: 'sector',
            label: 'Sector',
            value: options.sector,
            initial: 'All sectors',
            choices: [...new Set([...sectors, ...(options.sector ? [options.sector] : [])])]
                .map((sector) => [sector, sector]),
        },
        {
            name: 'type',
            label: 'Security type',
            value: options.type,
            initial: 'Stocks and ETFs',
            choices: [['STOCK', 'Stocks'], ['ETF', 'ETFs']],
        }
    ];

    function navigate(href: string) {
        setError('');
        startTransition(() => router.push(href, { scroll: false }))
    }

    function search(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        const fields = new FormData(event.currentTarget);
        const params = new URLSearchParams();
        for (const name of ['q', 'index', 'sector', 'type', 'minPrice', 'maxPrice']) {
            const value = fields.get(name);
            if (typeof value === 'string' && value.trim()) {
                params.set(name, value.trim());
            }
        }

        const [sort, direction] = String(fields.get('order')).split(':');
        params.set('sort', sort);
        params.set('direction', direction);
        params.set('pageSize', String(pageSize));

        try {
            navigate(marketSearchHref(parseStockSearch(params)));
        } catch(error) {
            setError(error instanceof Error ? error.message : 'Check your search filters.');
        }
    }

    return (
        <section aria-labelledby="find-stocks" className="@container rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
            <form aria-label="Stock filters" onSubmit={search} noValidate>
                <fieldset disabled={pending}>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <h2 id="find-stocks" className="text-sm font-semibold">Find Stocks</h2>

                        <div className="flex items-center gap-2 text-sm @min-[44rem]:text-xs">
                            <label htmlFor="stock-sort">Sort</label>
                            <select
                                id="stock-sort"
                                name="order"
                                className={`${control} w-40`}
                                defaultValue={`${options.sort}:${options.direction}`}
                                onChange={(event) => event.currentTarget.form?.requestSubmit()}
                            >
                                {sortChoices.map(([value, label]) => (
                                    <option key={value} value={value}>{label}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="grid gap-1.5 @xs:grid-cols-2 @min-[44rem]:grid-cols-[minmax(8rem,2fr)_minmax(5.5rem,1fr)_minmax(6.5rem,1.4fr)_minmax(6rem,1.2fr)_minmax(4rem,.8fr)_minmax(4rem,.8fr)_auto]">
                        <input 
                            aria-label="Symbol or name"
                            name="q"
                            placeholder="Symbol or name"
                            defaultValue={options.q ?? ''}
                            className={control}
                        />

                        {selects.map(({ name, label, value, initial, choices }) => (
                            <div key={name} className="relative min-w-0">
                                <select
                                    aria-label={label}
                                    name={name}
                                    defaultValue={value ?? ''}
                                    className={dropdown}
                                >
                                    <option value="">{initial}</option>
                                    {choices.map(([value, label]) => (
                                        <option key={value} value={value}>{label}</option>
                                    ))}
                                </select>
                                <span aria-hidden="true" className={dropdownFade} />
                                <span aria-hidden="true" className={dropdownArrow} />
                            </div>
                        ))}

                        <input
                            aria-label="Minimum price"
                            name="minPrice"
                            inputMode="decimal"
                            placeholder="Min $"
                            defaultValue={options.minPrice ?? ''}
                            className={control}
                        />
                        <input
                            aria-label="Maximum price"
                            name="maxPrice"
                            inputMode="decimal"
                            placeholder="Max $"
                            defaultValue={options.maxPrice ?? ''}
                            className={control}
                        />

                        <div className="flex gap-1.5">
                            <button type="submit" className={`${filterButton} bg-red-800 text-white hover:bg-red-900`}>
                                Search
                            </button>
                            <button type="button" className={`${filterButton} border border-stone-300 bg-white text-stone-800 hover:bg-stone-50`}
                                onClick={(event) => {
                                    event.currentTarget.form?.reset();
                                    navigate('/markets');
                                }}
                            >
                                Clear
                            </button>
                        </div>
                    </div>
                </fieldset>

                {error && <p role="alert" className="mt-2 text-sm text-red-900">{error}</p>}
            </form>

            {rows.length === 0 ? (
                <p className="py-5 text-sm text-stone-600">
                    {total === 0 ? 'No securities match your filters.' : 'No results on this page.'}
                </p>
            ) : (
                <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-stone-200 text-stone-600">
                            <tr>
                                <th scope="col" className="py-1.5 pr-3">Symbol</th>
                                <th scope="col" className="py-1.5 pr-3">Name</th>
                                <th scope="col" className="py-1.5 pr-3">Sector</th>
                                <th scope="col" className="px-2 py-1.5 text-right">Price</th>
                                <th scope="col" className="px-2 py-1.5 text-right">Day</th>
                                <th scope="col" className="py-1.5 pl-2 text-right">Volume</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                            {rows.map((row) => (
                                <tr key={row.id}>
                                    <th scope="row" className="py-1.5 pr-3">
                                        <Link
                                            href={`/stock/${encodeURIComponent(row.symbol)}`}
                                            className="font-semibold text-red-800 hover:underline"
                                        >
                                            {row.symbol}
                                        </Link>
                                    </th>
                                    <td className="py-1.5 pr-3">
                                        {row.companyName}
                                        {row.securityType === 'ETF' && (
                                            <span className="ml-1 rounded bg-stone-100 px-1 text-xs text-stone-700">
                                                ETF
                                            </span>
                                        )}
                                    </td>
                                    <td className="py-1.5 pr-3 text-stone-600">{row.sector ?? '—'}</td>
                                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                                        {formatClose(row.close)}
                                    </td>
                                    <td className="whitespace-nowrap px-2 py-1.5 text-right">
                                        <Change value={row.dayChangePercent} />
                                    </td>
                                    <td className="whitespace-nowrap py-1.5 pl-2 text-right tabular-nums">
                                        {row.volume === null ? '—' : volumeFormat.format(BigInt(row.volume))}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-stone-600">
                <p>{countFormat.format(total)} {total === 1 ? 'result' : 'results'}</p>
                {total > 0 && (
                    <nav aria-label="Stock search pages" className="flex items-center gap-2">
                        {page > 1 ? (
                            <Link
                                scroll={false}
                                className={outlineButton}
                                href={marketSearchHref({ ...options, page: Math.min(page - 1, pageCount) })}
                            >
                                Previous
                            </Link>
                        ) : (
                            <span className={`${outlineButton} opacity-60`} aria-disabled="true">
                                Previous
                            </span>
                        )}

                        <span>Page {page} of {pageCount}</span>
                        {page < pageCount ? (
                            <Link
                                scroll={false}
                                className={outlineButton}
                                href={marketSearchHref({ ...options, page: page + 1 })}
                            >
                                Next
                            </Link>
                        ) : (
                            <span className={`${outlineButton} opacity-60`} aria-disabled="true">
                                Next
                            </span>
                        )}
                    </nav>
                )}
            </div>
        </section>
    );
}
