import { PublicHolding } from "@/lib/investorTypes";
import { formatPercent, formatPrice } from "@/lib/listRules";
import Link from "next/link";

interface PublicPortfolioPanelProps {
    holdings: PublicHolding[];
}

function changeColor(percent: number | null): string {
    if (percent !== null && percent > 0) {
        return 'text-green-800';
    }
    if (percent !== null && percent < 0) {
        return 'text-red-800';
    }

    return '';
}

export default function PublicPortfolioPanel({ holdings }: PublicPortfolioPanelProps) {
    return (
        <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Holdings</h2>
            <div className="rounded-lg bg-white px-5 py-3 shadow-lg">
                {holdings.length === 0 ? (
                    <p className="py-4 text-center text-sm text-gray-700">No holdings yet.</p>
                ) : (
                    
                    <div>
                        <table className="w-full text-center text-sm">
                            <thead className="border-b border-gray-300">
                                <tr>
                                    <th className="px-3 py-2 text-left font-semibold">Symbol</th>
                                    <th className="px-3 py-2 text-left">Shares</th>
                                    <th className="px-3 py-2 text-left">Avg Cost</th>
                                    <th className="px-3 py-2 text-left">Price</th>
                                    <th className="px-3 py-2 text-left">Day</th>
                                    <th className="px-3 py-2 text-left">Value</th>
                                    <th className="px-3 py-2 text-left">Gain</th>
                                </tr>
                            </thead>
                            <tbody>
                                {holdings.map((holding) => (
                                    <tr key={holding.symbol} className="border-b border-gray-100 last:border-b-0">
                                        <td className="px-3 py-1.5 text-left font-semibold text-red-800">
                                            <Link
                                                href={`/stock/${encodeURIComponent(holding.symbol)}`}
                                                className="underline-offset-4 hover:underline focus-visible:underline">
                                                    {holding.symbol}</Link></td>
                                        <td className="px-3 py-1.5 tabular-nums">{holding.shares}</td>
                                        <td className="px-3 py-1.5 tabular-nums">{formatPrice(holding.avgCost)}</td>
                                        <td className="px-3 py-1.5 tabular-nums">{formatPrice(holding.close)}</td>
                                        <td className={`px-3 py-1.5 tabular-nums ${changeColor(holding.dayChangePercent)}`}>
                                            {formatPercent(holding.dayChangePercent)}
                                        </td>
                                        <td className="px-3 py-1.5 tabular-nums">{formatPrice(holding.value)}</td>
                                        <td className={`px-3 py-1.5 tabular-nums ${changeColor(holding.gainPercent)}`}>
                                            {formatPercent(holding.gainPercent)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </section>
    );
}