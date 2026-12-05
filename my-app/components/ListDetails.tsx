import { formatPercent, formatPrice, ListCardSummary, ListItemDetail } from "@/lib/listRules";
import OwnerBadge from "./OwnerBadge";

interface ListDetailProps {
    title: string;
    owner: ListCardSummary['owner'];
    description: string | null;
    items: ListItemDetail[];
}

export default function ListDetails({ title, owner, description, items }: ListDetailProps) {
    return (
        <section className="flex flex-col gap-4 rounded-lg bg-white p-5 shadow-lg">
            <header className="flex flex-col gap-2">
                <h1 className="text-xl font-semibold">{title}</h1>
                <OwnerBadge username={owner.username} avatarUrl={owner.avatarUrl} />
                {description !== null && description !== '' && (
                    <p className="text-sm text-gray-700">{description}</p>
                )}
            </header>

            {items.length === 0 ? (
                <p className="text-sm text-gray-700">This list has no stocks yet.</p>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="sr-only">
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
                        <tbody>
                            {items.map((item, index) => (
                                <ListItemRow key={item.securityId} item={item} />
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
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
            <td className="py-2 pr-3 font-semibold text-red-800">{item.symbol}</td>
            <td className="py-2 pr-3 text-gray-800">{item.companyName}</td>
            <td className="py-2 pr-3 font-bold">{item.rating}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{formatPrice(item.close)}</td>
            <td className={`py-2 pr-3 text-right tabular-nums ${changeColor}`}>{formatPercent(item.dayChangePercent)}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{formatPrice(item.targetPrice)}</td>
            <td className="py-2 text-gray-700">{item.note ?? ''}</td>
        </tr>
    );
}