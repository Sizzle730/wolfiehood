'use client';

import { createContext, useContext, useEffect, type ReactNode } from "react";
import type { Viewer } from "@/lib/definitions";

const ViewerContext = createContext<Viewer | null>(null);

export function ViewerProvider({ viewer, children } : { viewer: Viewer | null; children: ReactNode}) {
    useEffect(() => {
        if (!viewer) return;

        function recheckRestoredPage(event: PageTransitionEvent) {
            if (event.persisted) window.location.reload();
        }

        window.addEventListener('pageshow', recheckRestoredPage);
        return () => window.removeEventListener('pageshow', recheckRestoredPage);
    }, [viewer]);
    
    return (
        <ViewerContext.Provider value={viewer}>
            {children}
        </ViewerContext.Provider>
    );
}

export function useViewer() {
    return useContext(ViewerContext);
}