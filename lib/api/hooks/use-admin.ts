import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateSeason } from '@/lib/api/query-keys';
import { toast } from '@/hooks/use-toast';

export function useAdminMutation(season: number, mutationFn: () => Promise<string>) {
  const queryClient = useQueryClient();
  return useMutation<string, Error, void>({
    mutationFn,
    onSuccess: (result) => {
      toast({
        title: "Success",
        description: result,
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
