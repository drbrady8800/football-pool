import { InferSelectModel } from "drizzle-orm";

import games from '@/db/schema/games';
import picks from '@/db/schema/picks';
import scorePredictions from '@/db/schema/scorePredictions';
import teams from '@/db/schema/teams';
import users from '@/db/schema/users';

// Games
export type Game = InferSelectModel<typeof games>;
export type GameWithTeams = Game & { homeTeam: InferSelectModel<typeof teams>, awayTeam: InferSelectModel<typeof teams> };

// Picks
export type Pick = InferSelectModel<typeof picks>;
export type PickWithGameTeamUser = Pick & { game: GameWithTeams, winningTeam: Team, losingTeam: Team, user: PublicUser };

// Score Predictions
export type ScorePrediction = InferSelectModel<typeof scorePredictions>;

// Teams
export type Team = InferSelectModel<typeof teams>;

// Users: only these columns are ever sent to the client; email, admin status
// and the Clerk link stay on the server.
export const publicUserColumns = { id: true, name: true } as const;
type UserRow = InferSelectModel<typeof users>;
export type PublicUser = { id: UserRow["id"]; name: UserRow["name"] };
export type User = PublicUser;
