import Link from "next/link";
import { formatDay, formatPercent, formatPrice, ListCardSummary, ListItemDetail, RATING_LABELS } from "@/lib/listRules";
import OwnerBadge from "./OwnerBadge";
import { ReactNode } from "react";

interface ListDetailProps {
    title: string;
    owner: ListCardSummary['owner'];
    description: string | null;
    items: ListItemDetail[];
    actions: ReactNode;
    updatedAt: string;
}

export default function ListDetails({ title, owner, description, items, actions, updatedAt }: ListDetailProps) {
    return (
        <div className="flex flex-col gap-4">
            <header className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <h1 className="text-xl font-semibold">{title}</h1>
                    {actions}
                </div>

                <div className="flex items-center gap-1 text-sm">
                    <OwnerBadge investorId={owner.id} username={owner.username} avatarUrl={owner.avatarUrl} />
                    <span className="text-gray-700">· updated {formatDay(updatedAt)}</span>
                </div>

                {description !== null && description !== '' ? (
                        <p className="text-sm text-gray-700">{description}</p>
                    ) : (
                        <p className="text-sm text-gray-700">No description yet.</p>
                    )}
            </header>
            
            <section className="rounded-lg bg-white px-4 py-2 shadow-lg">
                {items.length === 0 ? (
                    <p className="text-sm text-gray-700">This list has no stocks yet.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b border-gray-300 text-xs text-gray-600">
                                <tr>
                                    <th scope="col" className="py-2 pr-3">Symbol</th>
                                    <th scope="col" className="py-2 pr-3">Name</th>
                                    <th scope="col" className="py-2 pr-3">Rating</th>
                                    <th scope="col" className="py-2 pr-3 text-right">Price</th>
                                    <th scope="col" className="py-2 pr-3 text-right">Day</th>
                                    <th scope="col" className="py-2 pr-3 text-right">Target</th>
                                    <th scope="col" className="py-2">Note</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-300">
                                {items.map((item, index) => (
                                    <ListItemRow key={item.securityId} item={item} />
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
}

function ListItemRow({ item }: { item: ListItemDetail; }) {
    let changeColor = 'text-gray-500';
    if (item.dayChangePercent !== null && item.dayChangePercent > 0) {
        changeColor = 'text-green-800';
    }
    if (item.dayChangePercent !== null && item.dayChangePercent < 0) {
        changeColor = 'text-red-800';
    }

    return (
        <tr>
            <td className="py-2 pr-3 font-semibold text-red-800">
                <Link
                    href={`/stock/${encodeURIComponent(item.symbol)}`}
                    className="underline-offset-4 hover:underline focus-visible:underline"
                >
                    {item.symbol}
                </Link>
            </td>
            <td className="py-2 pr-3 text-gray-800">{item.companyName}</td>
            <td className="py-2 pr-3 font-bold">{RATING_LABELS[item.rating]}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{formatPrice(item.close)}</td>
            <td className={`py-2 pr-3 text-right tabular-nums ${changeColor}`}>{formatPercent(item.dayChangePercent)}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{formatPrice(item.targetPrice)}</td>
            <td className="py-2 text-gray-700">{item.note ?? ''}</td>
        </tr>
    );
}