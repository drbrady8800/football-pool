import { Suspense } from "react";

import { PageShell } from "@/components/page";
import { BracketView } from "@/components/bracket/bracket-view";

export default function BracketPage() {
  return (
    <PageShell>
      <Suspense>
        <BracketView />
      </Suspense>
    </PageShell>
  );
}
