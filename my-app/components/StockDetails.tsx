import Link from "next/link";
import type { ReactNode } from "react";
import { Change, formatClose } from "@/components/MarketOverview";
import StockTradeAction from '@/components/StockTradeAction';
import AddToListButton from "@/components//AddToListButton";
import { RATING_LABELS } from "@/lib/listRules";
import type { MarketIndex, StockDetail } from "@/lib/marketTypes";

const indexLabels: Record<MarketIndex, string> = {
    SP500: 'S&P 500',
    DOW30: 'Dow 30',
    NASDAQ: 'NASDAQ',
};

const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const count = new Intl.NumberFormat('en-US');
const compactNumber = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
const compactDollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 });
const ratio = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const linkClass = 'font-semibold text-red-800 underline-offset-4 hover:underline focus-visible:underline';

function formatAmount(value: string | null, formatter: Intl.NumberFormat) {
    return value === null ? '—' : formatter.format(Number(value));
}

function DetailCard({ id, title, children }: { id: string; title: string; children: ReactNode }) {
    return (
        <section aria-labelledby={id} className="min-w-0 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
            <h2 id={id} className="mb-3 text-sm font-semibold">{title}</h2>
            {children}
        </section>
    );
}

function MetricGrid({ metrics, columns = 'grid-cols-2' }: { metrics: ReadonlyArray<readonly [string, ReactNode]>; columns?: string; }) {
    return (
        <dl className={`grid gap-x-4 gap-y-3 ${columns}`}>
            {metrics.map(([label, value]) => (
                <div key={label} className="min-w-0">
                    <dt className="text-xs text-stone-600">{label}</dt>
                    <dd className="break-words text-sm font-semibold tabular-nums">{value}</dd>
                </div>
            ))}
        </dl>
    );
}

export default function StockDetails({ stock }: { stock: StockDetail }) {
    const { symbol, companyName, exchange, sector, subIndustry, indexMemberships, market, returns, fundamentals, ratingSummary } = stock;
    const indexNames = indexMemberships.map((index) => indexLabels[index]).join(', ');
    const marketContext = [exchange, sector, subIndustry, indexNames && `Indexes: ${indexNames}`].filter(Boolean).join(' · ');
    const ratingRows = [
        [2, ratingSummary.strongBuy],
        [1, ratingSummary.buy],
        [0, ratingSummary.hold],
        [-1, ratingSummary.sell],
        [-2, ratingSummary.strongSell]
    ] as const;
    const listCount = ratingRows.reduce((total, [, ratings]) => total + ratings, 0);
    const listsHref = `/lists?${new URLSearchParams({ scope: 'browse', symbol })}`;

    return (
        <div className="mx-auto max-w-6xl space-y-4">
            <Link href='/markets' className={`text-sm ${linkClass}`}>Back to Markets</Link>
            <header className="grid items-center gap-x-4 gap-y-3 md:grid-cols-[minmax(0,1fr)_auto]">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2">
                        <h1 className="text-2xl font-semibold tracking-tight">{symbol}</h1>
                        <p className="text-2xl text-stone-700">{companyName}</p>
                    </div>
                    {marketContext && <p className="mt-1 text-xs text-stone-600">{marketContext}</p>}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-3 justify-self-end">
                    {market && (
                        <div className="flex items-center gap-2 whitespace-nowrap">
                            <span className="sr-only">Latest close</span>
                            <span className="text-2xl font-semibold tabular-nums">
                                {formatClose(market.close)}
                            </span>
                            <Change value={market.dayChangePercent} />
                        </div>
                    )}
                    <StockTradeAction key={stock.id} target={{ securityId: stock.id, symbol, companyName, close: market?.close ?? null }} />
                    <AddToListButton key={`list-${stock.id}`} securityId={stock.id} symbol={symbol} />
                </div>
            </header>
            <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-4">
                    <DetailCard id="stock-statistics" title="Statistics">
                        {market ? (
                            <MetricGrid metrics={[
                                ['Open', formatClose(market.open)],
                                ['Day high', formatClose(market.dayHigh)],
                                ['Day low', formatClose(market.dayLow)],
                                ['Volume', formatAmount(market.volume, compactNumber)],
                                ['52-week high', formatClose(market.fiftyTwoWeekHigh)],
                                ['52-week low', formatClose(market.fiftyTwoWeekLow)],
                                ['Average volume', formatAmount(market.averageVolume, compactNumber)],
                                ['Market cap', formatAmount(market.marketCap, compactDollars)],
                                ['P/E ratio', market.peRatio === null ? '—' : ratio.format(market.peRatio)],
                                ['As of', <time key="as-of" dateTime={market.asOf}>{date.format(new Date(`${market.asOf}T00:00:00Z`))}</time>]
                            ]} />
                        ) : (
                             <p className="text-sm text-stone-600">No closing prices are available.</p>
                        )}
                    </DetailCard>

                    <DetailCard id="stock-returns" title="Returns">
                        <MetricGrid columns="grid-cols-3 sm:grid-cols-5" metrics={[
                            ['1W', <Change key="1w" value={returns.oneWeek} />],
                            ['1M', <Change key="1m" value={returns.oneMonth} />],
                            ['3M', <Change key="3m" value={returns.threeMonths} />],
                            ['6M', <Change key="6m" value={returns.sixMonths} />],
                            ['1Y', <Change key="1y" value={returns.oneYear} />],
                        ]} />
                    </DetailCard>
                </div>

                <div className="space-y-4">
                    <DetailCard id="stock-fundamentals" title={fundamentals?.fiscalYear == null ? 'Fundamentals' : `Fundamentals (FY ${fundamentals.fiscalYear})`}>
                        {fundamentals ? (
                            <MetricGrid metrics={[
                                ['Revenue', formatAmount(fundamentals.revenue, compactDollars)],
                                ['Net income', formatAmount(fundamentals.netIncome, compactDollars)],
                                ['EPS', formatClose(fundamentals.eps)],
                                ['Total assets', formatAmount(fundamentals.assets, compactDollars)],
                                ['Liabilities', formatAmount(fundamentals.liabilities, compactDollars)],
                                ['Equity', formatAmount(fundamentals.equity, compactDollars)],
                            ]} />
                        ) : (
                            <p className="text-sm text-stone-600">Annual fundamentals are unavailable.</p>
                        )}
                    </DetailCard>

                    <DetailCard id="stock-ratings" title="Published list ratings">
                        {listCount === 0 ? (
                            <p className="text-sm text-stone-600">No published lists include {symbol} yet.</p>
                        ) : (
                            <>
                                <p className="mb-2 text-xs text-stone-600">
                                    {count.format(listCount)} published {listCount === 1 ? 'list' : 'lists'}
                                </p>
                                <dl className="divide-y divide-stone-100 border-t border-stone-200 text-sm">
                                    {ratingRows.map(([rating, total]) => (
                                        <div key={rating} className="flex justify-between gap-2 py-1.5">
                                            <dt>{RATING_LABELS[rating]}</dt>
                                            <dd className="font-semibold tabular-nums">{count.format(total)}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </>
                        )}
                        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                            <p className="text-stone-600">
                                Average target: <strong className="text-gray-900">{formatClose(ratingSummary.averageTargetPrice)}</strong>
                            </p>
                            <Link href={listsHref} className={linkClass}>View lists containing {symbol}</Link>
                        </div>
                    </DetailCard>
                </div>
            </div>
        </div>
    );
}