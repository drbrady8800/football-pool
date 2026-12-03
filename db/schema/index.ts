import * as relations from '@/db/schema/_relations';
import games from '@/db/schema/games';
import picks from '@/db/schema/picks';
import playerMerges from '@/db/schema/playerMerges';
import teams from '@/db/schema/teams';
import users from '@/db/schema/users';
import scorePredictions from '@/db/schema/scorePredictions';

const schema = { games, picks, playerMerges, teams, users, scorePredictions, ...relations };

export default schema;
