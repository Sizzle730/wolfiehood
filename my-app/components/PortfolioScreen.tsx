'use client';

import Link from "next/link";
import { useState } from "react";
import { Change, formatClose } from "@/components/MarketOverview";
import TradeModal, { tradeFillMessage, type TradeTarget } from "@/components/TradeModal";
import StartOverButton from '@/components/StartOverButton';
import TradeToast from "./TradeToast";
import { portfolioHref } from "@/lib/portfolioPaging";
import type { PortfolioPosition, PortfolioResponse, TradeHistoryPage } from "@/lib/portfolioTypes";
import { STARTING_CASH } from "@/lib/tradingRules";

// number formats
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const count = new Intl.NumberFormat('en-US');
const quoteDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const fillDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'America/New_York' });

// tailwind classes
const panel = 'rounded-xl border border-stone-200 bg-white p-4 shadow-sm';
const dataCell = 'px-2 py-2 text-right tabular-nums';
const linkClass = 'font-semibold text-red-800 hover:underline focus-visible:underline';
const pageButton = 'rounded-md border border-stone-300 px-3 py-1.5 font-medium hover:bg-stone-100';

function StockLink({ symbol }: {symbol: string}) {
    return <Link href={`/stock/${encodeURIComponent(symbol)}`} className={linkClass}>{symbol}</Link>;
}

function PositionsTable({ positions }: { positions: PortfolioPosition[]}) {
    const [target, setTarget] = useState<TradeTarget | null>(null);
    const [notice, setNotice] = useState('');

    return (
        <section aria-labelledby="portfolio-positions" className={panel}>
            <h2 id="portfolio-positions" className="mb-3 text-sm font-semibold">Positions</h2>
            <TradeToast message={notice} onDismiss={() => setNotice('')} />
            {positions.length ? (
                <div className="overflow-x-auto">
                    <table aria-labelledby="portfolio-positions" className="w-full whitespace-nowrap text-sm">
                        <thead className="border-b border-stone-200 text-stone-600">
                            <tr>
                                <th scope="col" className="py-2 text-left">Symbol</th>
                                {['Shares', 'Avg cost', 'Price', 'Day', 'Value', 'Gain'].map((label) => (
                                    <th key={label} scope="col" className={dataCell}>{label}</th>
                                ))}
                                <th scope="col" className={dataCell}><span className="sr-only">Action</span></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                            {positions.map((position) => (
                                <tr key={position.securityId}>
                                    <th scope="row" className="py-2 text-left"><StockLink symbol={position.symbol} /></th>
                                    <td className={dataCell}>{count.format(position.shares)}</td>
                                    <td className={dataCell}>{formatClose(position.avgCost)}</td>
                                    <td className={dataCell}>{formatClose(position.close)}</td>
                                    <td className={dataCell}><Change value={position.dayChangePercent} /></td>
                                    <td className={dataCell}>{currency.format(Number(position.value))}</td>
                                    <td className={dataCell}><Change value={position.gainPercent} /></td>
                                    <td className={dataCell}>
                                        <button type="button" aria-label={`Sell ${position.symbol}`} className={pageButton}
                                            onClick={() => {
                                                setNotice('');
                                                setTarget({
                                                    securityId: position.securityId,
                                                    symbol: position.symbol,
                                                    close: position.close,
                                                });
                                            }}>
                                            Sell
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <p className="text-sm text-stone-600">You don’t hold any stocks yet.</p>
            )}
            {target && (
                <TradeModal target={target} initialSide="SELL" onDismiss={() => setTarget(null)}
                    onFilled={(fill) => {
                        setNotice(tradeFillMessage(target.symbol, fill));
                        setTarget(null);
                    }}
                />
            )}
        </section>
    );
}

function TradeHistory({ tradePage }: { tradePage: TradeHistoryPage }) {
    const { rows, total, page, pageSize } = tradePage;
    const lastPage = Math.max(1, Math.ceil(total / pageSize));

    return (
        <section aria-labelledby="portfolio-history" className={panel}>
            <h2 id="portfolio-history" className="mb-3 text-sm font-semibold">Trade history</h2>
            {rows.length ? (
                <div className="overflow-x-auto">
                    <table aria-labelledby="portfolio-history" className="w-full whitespace-nowrap text-sm">
                        <thead className="border-b border-stone-200 text-stone-600">
                            <tr>
                                {['Date', 'Side', 'Symbol'].map((label) => (
                                    <th key={label} scope="col" className="py-2 pr-3 text-left">{label}</th>
                                ))}
                                {['Shares', 'Price', 'Total'].map((label) => (
                                    <th key={label} scope="col" className={dataCell}>{label}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                            {rows.map((trade) => (
                                <tr key={trade.id}>
                                    <td className="py-2 pr-3">
                                        <time dateTime={trade.tradedAt}>{fillDate.format(new Date(trade.tradedAt))}</time>
                                    </td>
                                    <td className="py-2 pr-3">{trade.side === 'BUY' ? 'Buy' : 'Sell'}</td>
                                    <td className="py-2 pr-3"><StockLink symbol={trade.symbol} /></td>
                                    <td className={dataCell}>{count.format(trade.shares)}</td>
                                    <td className={dataCell}>{formatClose(trade.price)}</td>
                                    <td className={dataCell}>{currency.format(Number(trade.total))}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <p className="text-sm text-stone-600">{total === 0 ? 'You haven’t placed any trades yet.' : 'No trades on this page.'}</p>
            )}
            {total > 0 && (
                <nav aria-label="Trade history pagination" className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <p className="text-stone-600">{count.format(total)} {total === 1 ? 'trade' : 'trades'}</p>
                    <div className="flex items-center gap-3">
                        {page > 1 && (
                            <Link className={pageButton} href={portfolioHref(Math.min(page - 1, lastPage), pageSize)}>Previous</Link>
                        )}
                        <span>Page {count.format(page)} of {count.format(lastPage)}</span>
                        {page < lastPage && <Link className={pageButton} href={portfolioHref(page + 1, pageSize)}>Next</Link>}
                    </div>
                </nav>
            )}
        </section>
    );
}

export default function PortfolioScreen({ data }: { data: PortfolioResponse }) {
    const { summary, positions, tradePage } = data;

    return (
        <div className="space-y-4">
            <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h1 className="text-2xl font-semibold tracking-tight">My Portfolio</h1>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="text-sm text-stone-600">
                        {summary.asOf ? (
                            <>Simulated money · Valued at the close on{' '}
                                <time dateTime={summary.asOf}>
                                    {quoteDate.format(new Date(`${summary.asOf}T00:00:00Z`))}
                                </time>
                            </>
                        ) : 'Simulated money · No closing prices imported yet.'}
                    </p>
                    <StartOverButton />
                </div>
            </header>

            <section aria-label="Portfolio summary">
                <dl className="grid gap-3 sm:grid-cols-3">
                    <div className={panel}>
                        <dt className="text-sm text-stone-600">Equity</dt>
                        <dd className="text-xl font-semibold tabular-nums">{currency.format(Number(summary.equity))}</dd>
                        <dd className="mt-1 text-sm text-stone-600">
                            <Change value={summary.totalReturn * 100} /> since {currency.format(STARTING_CASH)}
                        </dd>
                    </div>
                    <div className={panel}>
                        <dt className="text-sm text-stone-600">Cash</dt>
                        <dd className="text-xl font-semibold tabular-nums">{currency.format(Number(summary.cash))}</dd>
                    </div>
                    <div className={panel}>
                        <dt className="text-sm text-stone-600">Holdings</dt>
                        <dd className="text-xl font-semibold tabular-nums">{currency.format(Number(summary.holdingsValue))}</dd>
                    </div>
                </dl>
            </section>

            <PositionsTable positions={positions} />
            <TradeHistory tradePage={tradePage} />
        </div>
    );
}