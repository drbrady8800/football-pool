import { apiFetch } from '@/lib/api/client';

export function saveEasyMode(on: boolean): Promise<{ on: boolean }> {
  return apiFetch<{ on: boolean }>('/me/easy-mode', {
    method: 'PUT',
    json: { on },
    errorMessage: "Couldn't save your text size. Check your connection and try again."
  });
}
