import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

// The message says what to do next (use errorMessage()); "Try again" appears when a retry exists.
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-4 rounded-card border border-miss bg-card p-6">
      <div className="flex items-start gap-3">
        <AlertCircle aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-miss" />
        <p className="max-w-prose text-lg text-miss">{message}</p>
      </div>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
