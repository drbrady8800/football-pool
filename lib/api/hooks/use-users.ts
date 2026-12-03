import { useQuery } from '@tanstack/react-query';
import { getUsers, getUserById } from '@/lib/api/users';
import { type PublicUser } from '@/db/types';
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
