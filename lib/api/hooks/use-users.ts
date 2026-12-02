import { useQuery } from '@tanstack/react-query';
import { getUsers, getUserById } from '@/lib/api/users';
import { type PublicUser } from '@/db/types';
import { queryKeys } from '@/lib/api/query-keys';

export function useUsers() {
  return useQuery<PublicUser[]>({
    queryKey: queryKeys.users.list(),
    queryFn: () => getUsers(),
  });
}

export function useUserById(userId: string) {
  return useQuery<PublicUser>({
    queryKey: queryKeys.users.detail(userId),
    queryFn: () => getUserById(userId),
    enabled: !!userId,
  });
}
