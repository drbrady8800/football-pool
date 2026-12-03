// What an admin action reports back: a one-line summary plus anything the
// admin should look at. Routes send it as `report` beside the bare `message`.
export type AdminReport = { message: string; warnings: string[] };
export type GameSyncReport = AdminReport & { inserted: number; updated: number; unchanged: number };

export type PicksImportReport = AdminReport & {
  players: number;
  newPlayers: string[];
  added: number;
  unchanged: number;
  // a stored csv pick or score the file replaced; site picks that differ from
  // the file are kept and listed in warnings
  changed: { player: string; game: string; from: string; to: string }[];
  skipped: { row: number; player: string; reason: string }[]; // row 1 is the header
  notInFile: string[]; // have picks this season; left as they are
};
