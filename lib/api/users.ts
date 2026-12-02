import { type User } from '@/db/types';
import { apiFetch } from '@/lib/api/client';

export async function getUsers(): Promise<User[]> {
  const data = await apiFetch<{ users: User[] }>('/users', {
    errorMessage: 'Failed to fetch users',
    fixedMessage: true
  });
  return data.users;
}

export async function getUserById(userId: string): Promise<User> {
  const data = await apiFetch<{ user: User }>(`/users/${userId}`, {
    errorMessage: 'Failed to fetch user',
    fixedMessage: true
  });
  return data.user;
}
