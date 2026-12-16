import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AdminPlayer } from "@/db/utils/pool-users";
import { apiFetch } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";

export type { AdminPlayer };

export function useAdminUsers() {
  return useQuery<AdminPlayer[]>({
    queryKey: queryKeys.adminUsers.list(),
    // Who is linked changes under the admin (claims, other admins): always look again.
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const data = await apiFetch<{ season: number; players: AdminPlayer[] }>("/admin/users", {
        errorMessage: "Couldn't load the players. Try again."
      });
      return data.players;
    }
  });
}

export function useUnlinkPlayer() {
  const queryClient = useQueryClient();
  return useMutation<string, Error, string>({
    mutationFn: async (userId) => {
      const data = await apiFetch<{ message: string }>(`/admin/users/${encodeURIComponent(userId)}/unlink`, {
        method: "POST",
        errorMessage: "Couldn't unlink the player. Try again."
      });
      return data.message;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.adminUsers.list() })
  });
}

export function useEmailReceipt() {
  return useMutation<string, Error, string>({
    mutationFn: async (userId) => {
      const data = await apiFetch<{ outcome: string }>(`/admin/users/${encodeURIComponent(userId)}/receipt`, {
        method: "POST",
        errorMessage: "Couldn't send the email. Try again."
      });
      return data.outcome;
    }
  });
}

export type BackfillSummary = {
  checked: number;
  updated: number;
  unverified: number;
  noEmail: number;
  emailTaken: number;
  failed: number;
  receiptsSent: number;
  receiptsFailed: number;
};

export function useBackfillEmails() {
  const queryClient = useQueryClient();
  return useMutation<BackfillSummary, Error, void>({
    mutationFn: () => apiFetch<BackfillSummary>("/admin/users/backfill-emails", {
      method: "POST",
      errorMessage: "Couldn't backfill the emails. Try again."
    }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.adminUsers.list() })
  });
}
