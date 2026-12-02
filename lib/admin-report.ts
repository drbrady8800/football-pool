// What an admin action reports back: a one-line summary plus anything the
// admin should look at. Routes send it as `report` beside the bare `message`.
export type AdminReport = { message: string; warnings: string[] };
export type GameSyncReport = AdminReport & { inserted: number; updated: number; unchanged: number };
