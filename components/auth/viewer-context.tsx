"use client";

import { createContext, useContext, type ReactNode } from "react";

// What the browser may know about the person looking: their player and whether
// they run the pool. Null when signed out or not yet linked to a player.
// Never carries an email or a Clerk id.
export type ClientViewer = { playerId: string; isAdmin: boolean; isViewer: boolean } | null;

const ViewerContext = createContext<ClientViewer>(null);

export function ViewerProvider({ viewer, children }: { viewer: ClientViewer; children: ReactNode }) {
  return <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>;
}

export function useViewer(): ClientViewer {
  return useContext(ViewerContext);
}
