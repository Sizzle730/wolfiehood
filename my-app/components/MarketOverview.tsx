import type { MarketOverview as OverviewData, MarketIndex, StockSearchRow } from '@/lib/marketTypes';

const indexLabels: Record<MarketIndex, string> = {
    SP500: 'S&P 500',
    DOW30: 'Dow 30',
    NASDAQ: 'NASDAQ',
};

const dateFormat = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'long',
    timeZone: 'UTC',
});

const percentFormat = new Intl.NumberFormat('en-US', {
    style: 'percent',
    signDisplay: 'exceptZero',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const currencyFormat = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
});

const smallPriceFormat = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 6,
});

const countFormat = new Intl.NumberFormat('en-US');
const panel = 'min-w-0 rounded-xl border border-stone-200 bg-white p-4 shadow-sm';

export function MarketsHeading({ asOf = null }: { asOf?: string | null }) {
    return (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">Markets</h1>
            {asOf && (
                <p className="text-sm text-stone-600">
                    Closing prices for{' '}
                    <time dateTime={asOf}>
                        {dateFormat.format(new Date(`${asOf}T00:00:00Z`))}
                    </time>
                </p>
            )}
        </div>
    );
}

export function Change({ value }: { value: number | null }) {
    if (value === null) {
        return (
            <span className="text-gray-500">
                —<span className="sr-only"> Unavailable</span>
            </span>
        );
    }

    const color = value > 0
        ? 'text-green-800'
        : value < 0
            ? 'text-red-800'
            : 'text-gray-700';

    return (
        <span className={`whitespace-nowrap font-semibold tabular-nums ${color}`}>
            {percentFormat.format(value / 100)}
        </span>
    );
}

export function formatClose(close: string | null) {
    if (close === null) return '—';

    const amount = Number(close);
    return (amount < 1 ? smallPriceFormat : currencyFormat).format(amount);
}

function RankedStocks({ title, rows, className = '' }: { title: string; rows: StockSearchRow[], className?: string; }) {
    return (
        <section aria-label={title} className={`${panel} ${className}`}>
            <h2 className="mb-2 text-sm font-semibold">{title}</h2>

            {rows.length === 0 ? (
                <p className="text-sm text-stone-600">No results for this session.</p>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="sr-only">
                            <tr>
                                <th scope="col">Security</th>
                                <th scope="col">Close</th>
                                <th scope="col">Day change</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100 border-t border-stone-200">
                            {rows.map((row) => (
                                <tr key={row.id}>
                                    <th
                                        scope="row"
                                        className="whitespace-nowrap py-1.5 pr-2 font-semibold text-red-800"
                                    >
                                        {row.symbol}
                                        <span className="sr-only"> {row.companyName}</span>
                                    </th>
                                    <td className="whitespace-nowrap px-1 py-1.5 text-right tabular-nums">
                                        {formatClose(row.close)}
                                    </td>
                                    <td className="py-1.5 pl-2 text-right">
                                        <Change value={row.dayChangePercent} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}

export default function MarketOverview({ data }: { data: OverviewData }) {
    const { asOf, indexSummaries, sectorSummaries, gainers, losers, mostActive } = data;

    const rankedSectors = [...sectorSummaries].sort((left, right) =>
        (right.dayChangePercent ?? -Infinity) - (left.dayChangePercent ?? -Infinity) ||
        left.sector.localeCompare(right.sector)
    );

    return (
        <div className="space-y-4">
            <MarketsHeading asOf={asOf} />

            {asOf === null ? (
                <p className={panel}>No closing prices have been imported yet.</p>
            ) : (
                <>
                    <section aria-label="Indexes" className="grid gap-3 sm:grid-cols-3">
                        {indexSummaries.map((summary) => (
                            <article
                                key={summary.index}
                                aria-label={indexLabels[summary.index]}
                                className={`${panel} border-t-4 border-t-red-800`}
                            >
                                <div className="flex items-baseline justify-between gap-2">
                                    <h2 className="text-sm font-semibold">
                                        {indexLabels[summary.index]}
                                    </h2>
                                    <Change value={summary.dayChangePercent} />
                                </div>
                                <p className="mt-1 text-sm text-stone-700">
                                    {countFormat.format(summary.advancers)} rose,{' '}
                                    {countFormat.format(summary.decliners)} fell
                                </p>
                                <p className="mt-1 text-xs text-stone-600">
                                    {summary.comparedMembers === 0 ? (
                                        'No members with a comparable close.'
                                    ) : (
                                        <>
                                            Equal-weight average of {countFormat.format(summary.comparedMembers)}{' '}
                                            {summary.comparedMembers === 1 ? 'member' : 'members'}.
                                        </>
                                    )}
                                </p>
                            </article>
                        ))}
                    </section>

                    <div className="grid gap-3 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)_minmax(0,5fr)] md:grid-rows-2">
                        <section aria-labelledby="market-sectors" className={`${panel} md:col-start-1 md:row-[1_/_span_2]`}>
                            <h2 id="market-sectors" className="mb-2 text-sm font-semibold">Sectors today</h2>

                            {rankedSectors.length === 0 ? (
                                <p className="text-sm text-stone-600">No sector data is available.</p>
                            ) : (
                                <dl className="divide-y divide-stone-100 border-t border-stone-200">
                                    {rankedSectors.map((summary) => (
                                        <div key={summary.sector} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
                                            <dt>{summary.sector}</dt>
                                            <dd><Change value={summary.dayChangePercent} /></dd>
                                        </div>
                                    ))}
                                </dl>
                            )}
                        </section>

                        <RankedStocks
                            title="Top gainers (S&P 500)"
                            rows={gainers}
                            className="md:col-start-2 md:row-start-1"
                        />
                        <RankedStocks
                            title="Top losers (S&P 500)"
                            rows={losers}
                            className="	md:col-start-2 md:row-start-2"
                        />
                        <RankedStocks
                            title="Most active"
                            rows={mostActive}
                            className="md:col-start-3 md:row-[1_/_span_2]"
                        />
                    </div>
                </>
            )}
        </div>
    );
}