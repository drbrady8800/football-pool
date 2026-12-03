import { YearLink } from "@/components/year-link";
import { Button } from "@/components/ui/button";

// Nothing here yet: one plain sentence and, when there is one, the link that fixes it.
export function EmptyState({ title, href, linkLabel }: { title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-card border bg-card p-6">
      <p className="max-w-prose text-lg">{title}</p>
      {href && linkLabel && (
        <Button asChild variant="outline">
          <YearLink href={href}>{linkLabel}</YearLink>
        </Button>
      )}
    </div>
  );
}
