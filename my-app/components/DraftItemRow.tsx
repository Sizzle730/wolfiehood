import { DraftItem, Rating, RATING_CHOICES, RATING_LABELS, targetPriceProblem } from "@/lib/listRules";

interface DraftItemRowProps {
    item: DraftItem;
    isFirst: boolean;
    isLast: boolean;
    disabled: boolean;
    onRatingChange: (rating: Rating) => void;
    onTargetChange: (targetPrice: string) => void;
    onNoteChange: (note: string) => void;
    onMoveUp: () => void;
    onMoveDown: () => void;
    onRemove: () => void;
}

export default function DraftItemRow(props: DraftItemRowProps) {
    const { item, isFirst, isLast, disabled } = props;

    const targetProblem = targetPriceProblem(item.targetPrice);
    let targetBorder = 'border-gray-300';
    if (targetProblem != null) {
        targetBorder = 'border-red-700';
    }

    const fieldClasses = `rounded-md border px-2 py-1.5 text-sm outline-none focus:border-red-700 focus:ring-1 focus:ring-red-700`;
    const iconButtonClasses = `h-8 w-8 rounded-md border border-gray-300 bg-white text-sm hover:not-disabled:bg-grey-100 disabled:opacity-35`

    return (
        <li className="flex flex-wrap items-center gap-2 rounded-md bg-grey-100 px-3 py-2">
            <span className="w-14 font-semibold" title={item.companyName}>
                {item.symbol}
            </span>

            <select value={item.rating} disabled={disabled} aria-label={`Rating for ${item.symbol}`} 
                onChange={(event) => props.onRatingChange(Number(event.target.value) as Rating)}
                className={`${fieldClasses} border-gray-300 bg-white`}>
                {RATING_CHOICES.map((rating) => (
                    <option key={rating} value={rating}>{RATING_LABELS[rating]}</option>
                ))}
            </select>

            <input type="text" inputMode="decimal" value={item.targetPrice} disabled={disabled} placeholder="Target $"
                aria-label={`Target price for ${item.symbol}`} aria-invalid={targetProblem !== null} title={targetProblem ?? undefined}
                onChange={(event) => props.onTargetChange(event.target.value)}
                className={`${fieldClasses} ${targetBorder} w-24 bg-white`} />

            <input type="text" value={item.note} disabled={disabled} placeholder="Why?" aria-label={`Note for ${item.symbol}`}
                onChange={(event) => props.onNoteChange(event.target.value)}
                className={`${fieldClasses} min-w-0 flex-1 border-gray-300 bg-white`}/>

            <div className="flex gap-1">
                <button type="button" onClick={props.onMoveUp} disabled={disabled || isFirst} aria-label={`Move ${item.symbol} up`}
                    className={iconButtonClasses}>
                    ↑
                </button>

                <button type="button" onClick={props.onMoveDown} disabled={disabled || isLast} aria-label={`Move ${item.symbol} down`}
                    className={iconButtonClasses}>
                    ↓
                </button>

                <button type="button" onClick={props.onRemove} disabled={disabled} aria-label={`Remove ${item.symbol}`}
                    className={iconButtonClasses}>
                    ✕
                </button>
            </div>
        </li>
    )
}