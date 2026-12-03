import { Suspense } from "react";

import { PageShell } from "@/components/page";
import { PickSheetView } from "@/components/picks/pick-sheet";

export default function PicksPage() {
  return (
    <PageShell>
      <Suspense>
        <PickSheetView />
      </Suspense>
    </PageShell>
  );
}
