import { type PublicUser } from '@/db/types';
import { apiFetch } from '@/lib/api/client';
import { type SeasonHistory } from '@/lib/types';

export async function getUsers(year: number): Promise<PublicUser[]> {
  const data = await apiFetch<{ users: PublicUser[] }>(`/users?year=${year}`, {
    errorMessage: "Couldn't load the players. Reload the page to try again.",
    fixedMessage: true
  });
  return data.users;
}

export async function getUserById(userId: string): Promise<PublicUser> {
  const data = await apiFetch<{ user: PublicUser }>(`/users/${userId}`, {
    errorMessage: "Couldn't load this player. Reload the page to try again.",
    fixedMessage: true
  });
  return data.user;
}

export async function getUserHistory(userId: string): Promise<SeasonHistory[]> {
  const data = await apiFetch<{ history: SeasonHistory[] }>(`/users/${userId}/history`, {
    errorMessage: "Couldn't load the history. Reload the page to try again.",
    fixedMessage: true
  });
  return data.history;
}
