import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';
import { invalidateSeason } from '@/lib/api/query-keys';
import { toast } from '@/hooks/use-toast';

export function useAdminMutation<T extends { message: string }>(
  season: number,
  mutationFn: () => Promise<T>,
  successTitle = "Success"
): UseMutationResult<T, Error, void> {
  const queryClient = useQueryClient();
  return useMutation<T, Error, void>({
    mutationFn,
    onSuccess: (result) => {
      toast({
        title: successTitle,
        description: result.message,
        variant: "success"
      });
      return invalidateSeason(queryClient, season);
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive"
      });
    }
  });
}
