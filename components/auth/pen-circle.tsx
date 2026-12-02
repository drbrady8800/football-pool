import type { CSSProperties, ReactNode } from "react";

type PenCircleProps = {
  children: ReactNode;
  delayMs?: number;
  durationMs?: number;
};

// A hand-drawn, not quite closed loop of pen around its children.
export function PenCircle({ children, delayMs = 0, durationMs = 300 }: PenCircleProps) {
  const style = { "--pen-delay": `${delayMs}ms`, "--pen-duration": `${durationMs}ms` } as CSSProperties;
  return (
    <span className="relative inline-block">
      {children}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-3 -inset-y-2 h-[calc(100%+1rem)] w-[calc(100%+1.5rem)] overflow-visible text-pen"
        viewBox="0 0 200 60"
        preserveAspectRatio="none"
        fill="none"
      >
        <path
          className="pen-circle-path"
          style={style}
          d="M58 6C104 1 178 3 194 24C206 41 164 57 98 57C36 57 3 48 6 29C8 15 26 9 46 8"
          pathLength={1}
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  );
}
