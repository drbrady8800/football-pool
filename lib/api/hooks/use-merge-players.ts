import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { MergeConfirm, MergeSummary } from "@/db/utils/merge-players";
import { apiFetch } from "@/lib/api/client";

export type { MergeSummary, MergeConfirm };

// Always asked fresh: the numbers must be what a merge would do right now.
export function useMergePreview(fromId: string | null, intoId: string | null, attempt: number, active = true) {
  return useQuery<MergeSummary>({
    queryKey: ["merge-preview", fromId, intoId, attempt],
    enabled: active && fromId !== null && intoId !== null,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const data = await apiFetch<{ summary: MergeSummary }>(`/admin/users/${encodeURIComponent(fromId!)}/merge`, {
        query: { into: intoId },
        errorMessage: "Couldn't check the merge. Try again."
      });
      return data.summary;
    }
  });
}

export function useMergePlayers() {
  const queryClient = useQueryClient();
  return useMutation<MergeSummary, Error, { fromId: string; intoId: string; confirm: MergeConfirm }>({
    mutationFn: async ({ fromId, intoId, confirm }) => {
      const data = await apiFetch<{ summary: MergeSummary }>(`/admin/users/${encodeURIComponent(fromId)}/merge`, {
        method: "POST",
        json: { into: intoId, confirm },
        errorMessage: "Couldn't merge the players. Try again."
      });
      return data.summary;
    },
    onSuccess: async () => {
      // The merged-away player is gone: a preview refetch would only 404.
      queryClient.removeQueries({ queryKey: ["merge-preview"] });
      await queryClient.invalidateQueries();
    }
  });
}
