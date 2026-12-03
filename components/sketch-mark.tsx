import { cn } from '@/lib/utils';

// A hand-sketched ballpoint mark for the active nav item. Decorative only (the link carries
// aria-current). It draws in currentColor, so forced-colors / high-contrast still shows it;
// the parent link must be `relative`. Sizes are in rem, so it grows with easy mode.
// The draw-in is a short clip reveal that only runs when the person has not asked for less motion.
const paths = {
  // One stroke, a little wobbly, overshooting both ends of the label.
  underline: 'M2 6.2 C14 3.6 24 7.4 38 5 S62 3.8 76 6.1 S92 4.2 98 5.4',
  // A loose loop that starts inside the top-left, runs round, and overshoots where it began.
  circle:
    'M30 6 C14 4 3 14 4 28 C5 44 24 55 52 55 C82 55 97 42 96 26 C95 10 76 3 50 3 C38 3 27 6 20 11'
} as const;

export function SketchMark({ variant = 'underline', className }: { variant?: 'underline' | 'circle'; className?: string }) {
  const underline = variant === 'underline';
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox={underline ? '0 0 100 8' : '0 0 100 58'}
      preserveAspectRatio="none"
      className={cn(
        'pointer-events-none absolute overflow-visible text-pen motion-safe:animate-[sketch-reveal_280ms_ease-out_both]',
        underline ? '-left-1 w-[calc(100%+8px)] -bottom-1.5 h-2' : '-inset-1 size-[calc(100%+8px)]',
        className
      )}
    >
      <path d={paths[variant]} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
