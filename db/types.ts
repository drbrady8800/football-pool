import { InferSelectModel } from "drizzle-orm";

import games from '@/db/schema/games';
import picks from '@/db/schema/picks';
import scorePredictions from '@/db/schema/scorePredictions';
import teams from '@/db/schema/teams';
import users from '@/db/schema/users';

// Games
export type Game = InferSelectModel<typeof games>;
export type GameWithTeams = Game & { homeTeam: Team | null, awayTeam: Team | null };

// Picks
export type Pick = InferSelectModel<typeof picks>;
export type PickWithGameTeamUser = Pick & { game: GameWithTeams, winningTeam: Team, losingTeam: Team, user: PublicUser };

// Score Predictions
export type ScorePrediction = InferSelectModel<typeof scorePredictions>;

// Teams
export type Team = InferSelectModel<typeof teams>;

// Users: only these columns are ever sent to the client; email, admin status
// and the Clerk link stay on the server.
export const publicUserColumns = { id: true, name: true, isHidden: true } as const;
type UserRow = InferSelectModel<typeof users>;
// isHidden is true only for hidden players, who are sent only to viewers in HIDDEN_PLAYER_VIEWERS.
export type PublicUser = { id: UserRow["id"]; name: UserRow["name"]; isHidden?: UserRow["isHidden"] };
export type User = PublicUser;
