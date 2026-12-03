import * as relations from '@/db/schema/_relations';
import games from '@/db/schema/games';
import picks from '@/db/schema/picks';
import pickSubmissions from '@/db/schema/pickSubmissions';
import playerMerges from '@/db/schema/playerMerges';
import teams from '@/db/schema/teams';
import syncState from '@/db/schema/syncState';
import cfbdCalls from '@/db/schema/cfbdCalls';
import users from '@/db/schema/users';
import scorePredictions from '@/db/schema/scorePredictions';

const schema = { games, picks, pickSubmissions, playerMerges, teams, users, scorePredictions, syncState, cfbdCalls, ...relations };

export default schema;
