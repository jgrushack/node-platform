"use client";

import { MotionConfig } from "framer-motion";

// Honors the visitor's "reduce motion" setting for every Framer Motion
// animation in the app: movement and scale are dropped, fades are kept.
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
