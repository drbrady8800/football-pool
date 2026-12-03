import { Suspense } from "react";

import { BracketView } from "@/components/bracket/bracket-view";

export default function BracketPage() {
  return (
    <div className="w-full mx-auto px-4">
      <Suspense>
        <BracketView />
      </Suspense>
    </div>
  );
}
