export default function TradeToast({ message, onDismiss }: { message: string; onDismiss: () => void; }) {
    return (
        <div className="pointer-events-none fixed inset-x-4 bottom-4 z-50 sm:left-auto sm:w-80">
            <div className={message ? 'pointer-events-auto flex items-start gap-3 rounded-lg border border-green-200 bg-white p-3 text-sm shadow-lg' : undefined}>
                <p role="status" aria-atomic="true" className="flex-1 text-green-900">{message}</p>
                {message && (
                    <button type="button" onClick={onDismiss} className="shrink-0 rounded px-1 font-medium text-stone-700 hover:underline">
                        Dismiss
                    </button>
                )}
            </div>
        </div>
    );
}