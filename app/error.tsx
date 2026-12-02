"use client";

// A segment's error.tsx does not catch its own layout, so this one catches the
// dashboard layout (a Clerk or database outage) with the same card.
export { default } from "./(dashboard)/error";
