'use client';

import { createContext, useContext, type ReactNode } from "react";
import type { Viewer } from "@/lib/definitions";

const ViewerContext = createContext<Viewer | null>(null);

export function ViewerProvider({ viewer, children } : { viewer: Viewer | null; children: ReactNode}) {
    return (
        <ViewerContext.Provider value={viewer}>
            {children}
        </ViewerContext.Provider>
    );
}

export function useViewer() {
    return useContext(ViewerContext);
}