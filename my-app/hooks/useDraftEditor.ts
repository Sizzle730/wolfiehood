import { DraftItem, DraftState, Rating } from "@/lib/listRules";
import { useUndoRedo } from "./useUndoRedo";

type EditableField = { rating: Rating } | { targetPrice: string } | { note: string };

export function useDraftEditor(initialDraft: DraftState) {
    const history = useUndoRedo<DraftState>(initialDraft);

    function setDescription(description: string) {
        history.set((current) => ({ ...current, description }));
    }

    function addStock(stock: { securityId: string; symbol: string; companyName: string }) {
        history.set((current) => {
            for (const item of current.items) {
                if (item.securityId === stock.securityId) {
                    return current;
                }
            }
            const newItem: DraftItem = { ...stock, rating: 0, targetPrice: '', note: ''};
            return { ...current, items: [...current.items, newItem ] };
        });
    }

    function updateItem(index: number, change: EditableField) {
        history.set((current) => {
            const items = [...current.items];
            items[index] = { ...items[index], ...change };
            return { ...current, items };
        });
    }

    function moveItem(index: number, step: -1 | 1) {
        history.set((current) => {
            const otherIndex = index + step;
            if (otherIndex < 0 || otherIndex >= current.items.length) {
                return current;
            }
            const items = [...current.items];
            const moving = items[index];
            items[index] = items[otherIndex];
            items[otherIndex] = moving;
            return { ...current, items };
        });
    }

    function removeItem(index: number) {
        history.set((current) => {
            const items = [...current.items];
            items.splice(index, 1);
            return { ...current, items };
        });
    }

    return {
        draft: history.present,
        setDescription,
        addStock,
        updateItem,
        moveItem,
        removeItem,
        undo: history.undo,
        redo: history.redo,
        canUndo: history.canUndo,
        canRedo: history.canRedo,
    };
}