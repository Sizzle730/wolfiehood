import { formatDay, ListCardSummary } from "@/lib/listRules";
import { format } from "path";
import Link from "next/link";
import OwnerBadge from "./OwnerBadge";

interface ListCardGridProps {
    listCards: ListCardSummary[];
    total: number;
    page: number;
    pageSize: number;
    onPageChange: (page: number) => void;
}
export default function ListCardGrid({ listCards, total, page, pageSize, onPageChange }: ListCardGridProps) {
    const pageCount = Math.max(1, Math.ceil(total / pageSize));

    return (
        <div className="flex flex-col gap-4">
            {listCards.length === 0 ? (
                <p className="rounded-md bg-white p-6 text-center text-sm text-gray-700 shadow-md">
                    No lists found.
                </p>
            ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                    {listCards.map((card) => (
                        <li key={card.id}>
                            <ListCard card={card}/>
                        </li>
                    ))}
                </ul>
            )}
            <div className="flex items-center justify-between text-sm text-gray-700">
                <span>{total} {total === 1 ? 'result' : 'results'}</span>
                <div className="flex items-center gap-2">
                    <button type="button" onClick={() => onPageChange(page - 1)} disabled={page === 1} 
                    className="rounded-md border border-gray-300 bg-white px-3 py-1 hover:not-disabled:bg-gray-100 disabled:opacity-50 hover:not-disabled:cursor-pointer">
                        Previous
                    </button>
                    <span>Page <strong>{page}</strong> of {pageCount}</span>
                    <button type="button" onClick={() => onPageChange(page + 1)} disabled={page >= pageCount}
                        className="rounded-md border border-gray-300 bg-white px-3 py-1 hover:not-disabled:bg-gray-100 disabled:opacity-50 hover:not-disabled:cursor-pointer">
                        Next
                    </button>
                </div>
            </div>
        </div>
    );
}

export function ListCard({ card }: { card: ListCardSummary }) {
    let symbolsText = card.previewSymbols.join(', ');
    const hiddenCount = card.stockCount - card.previewSymbols.length;
    if (hiddenCount > 0) {
        symbolsText = `${symbolsText} and ${hiddenCount} more`;
    }
    if (card.stockCount === 0) {
        symbolsText = 'No stocks yet';
    }

    return (
        <div className="flex h-full flex-col gap-1.5 rounded-lg bg-white p-4 shadow-md">
            <h2 className="font-semibold">
                <Link href={`/lists/${card.id}`} className="text-red-800 hover:underline">
                    {card.title}
                </Link>
            </h2>
            <OwnerBadge investorId={card.owner.id} username={card.owner.username} avatarUrl={card.owner.avatarUrl}/>
            {card.description?.trim() && (
                <p className="whitespace-pre-wrap break-words text-sm text-gray-700">
                    {card.description}
                </p>
            )}
            <p className="text-sm">{symbolsText}</p>
            <p className="text-xs text-gray-700">
                {card.stockCount} {card.stockCount === 1 ? 'stock' : 'stocks'}
                {' ⋅ '}{card.likeCount} {card.likeCount === 1 ? 'like' : 'likes'}
                {' ⋅ '}{card.commentCount} {card.commentCount === 1 ? 'comment' : 'comments'}
                {' ⋅ '}updated {formatDay(card.updatedAt)}
            </p>
        </div>
    );
}
