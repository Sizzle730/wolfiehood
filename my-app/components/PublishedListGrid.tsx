import { ListCardSummary } from "@/lib/listRules";
import { ListCard } from "./ListCardGrid";

interface PublishedListsGridProps {
    publishedLists: ListCardSummary[];
}

export default function PublishedListsGrid({ publishedLists }: PublishedListsGridProps) {
    return (
        <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Recommendation Lists</h2>
            {publishedLists.length === 0 ? (
                <p className="rounded-lg bg-white p-6 text-center text-sm text-gray-700 shadow-lg">No published lists yet.</p>
            ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                    {publishedLists.map((card) => (
                        <li key={card.id}>
                            <ListCard card={card} />
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}