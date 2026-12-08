import { formatPercent, formatPrice } from "@/lib/listRules";
import { TrendingRow } from "@/lib/trendingTypes";
import Link from "next/link";

interface TrendingTableProps {
    rows: TrendingRow[];
}

export default function TrendingTable({ rows }: TrendingTableProps) {
    return (
        <section className="rounded-lg bg-white px-6 py-4 shadow-lg">
            {rows.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-700">No stocks have been rated in a published list yet.</p>

            ) : (

                <div>
                    <table className="w-full text-center text-sm">
                        <thead className="border-b border-gray-300 text-gray-700">
                            <tr>
                                <th className="px-3 py-2 font-semibold">Rank</th>
                                <th className="px-3 py-2 font-semibold">Symbol</th>
                                <th className="px-3 py-2 font-semibold">Score</th>
                                <th className="px-3 py-2 font-semibold"># of Investors</th>
                                <th className="px-3 py-2 font-semibold">Bullish Count</th>
                                <th className="px-3 py-2 font-semibold">Bearish Count</th>
                                <th className="px-3 py-2 font-semibold">Price</th>
                                <th className="px-3 py-2 font-semibold">Day</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <TrendingTableRow key={row.symbol} row={row} />
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}

function TrendingTableRow({ row }: { row: TrendingRow }) {
    let changeColor = '';
    if (row.dayChangePercent !== null && row.dayChangePercent > 0) {
        changeColor = 'text-green-800';
    }
    if (row.dayChangePercent !== null && row.dayChangePercent < 0) {
        changeColor = 'text-red-800';
    }

    return (
        <tr className="border-b border-gray-100 last:border-b-0">
            <td className="px-3 py-1.5 font-bold">{row.rank}</td>
            <td className="px-3 py-1.5">
                <Link href={`/stock/${encodeURIComponent(row.symbol)}`} className="font-semibold text-red-800 underline-offset-4 hover:underline focus-visible:underline">
                    {row.symbol}
                </Link>
            </td>
            <td className="px-3 py-1.5 tabular-nums">{row.score}</td>
            <td className="px-3 py-1.5 tabular-nums">{row.investorCount}</td>
            <td className="px-3 py-1.5 tabular-nums">{row.bullishCount}</td>
            <td className="px-3 py-1.5 tabular-nums">{row.bearishCount}</td>
            <td className="px-3 py-1.5 tabular-nums">{formatPrice(row.close)}</td>
            <td className={`px-3 py-1.5 tabular-nums ${changeColor}`}>{formatPercent(row.dayChangePercent)}</td>
        </tr>
    );
}