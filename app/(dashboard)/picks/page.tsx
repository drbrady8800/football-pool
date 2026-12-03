import { Suspense } from "react";

import { PickSheetView } from "@/components/picks/pick-sheet";

export default function PicksPage() {
  return (
    <div className="mx-auto w-full max-w-5xl">
      <Suspense>
        <PickSheetView />
      </Suspense>
    </div>
  );
}
