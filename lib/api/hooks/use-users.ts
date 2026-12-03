import { useQuery } from '@tanstack/react-query';
import { getUsers, getUserById, getUserHistory } from '@/lib/api/users';
import { type PublicUser } from '@/db/types';
import { type SeasonHistory } from '@/lib/types';
import { queryKeys } from '@/lib/api/query-keys';

export function useUsers(year: number) {
  return useQuery<PublicUser[]>({
    queryKey: queryKeys.users.list(year),
    queryFn: () => getUsers(year),
  });
}

export function useUserById(userId: string) {
  return useQuery<PublicUser>({
    queryKey: queryKeys.users.detail(userId),
    queryFn: () => getUserById(userId),
    enabled: !!userId,
  });
}

export function useUserHistory(userId: string) {
  return useQuery<SeasonHistory[]>({
    queryKey: queryKeys.users.history(userId),
    queryFn: () => getUserHistory(userId),
    enabled: !!userId,
  });
}
