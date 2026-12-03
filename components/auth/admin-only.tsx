import { YearLink } from "@/components/year-link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

// Shown in the app shell to anyone signed in who is not the pool admin.
export function AdminOnly({ name }: { name: string | null }) {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-xl">Only the pool admin can open this page</CardTitle>
      </CardHeader>
      {name && (
        <CardContent>
          <p className="text-muted-foreground">You&apos;re signed in as {name}.</p>
        </CardContent>
      )}
      <CardFooter>
        <Button asChild>
          <YearLink href="/leaderboard">Go to the leaderboard</YearLink>
        </Button>
      </CardFooter>
    </Card>
  );
}
