"use client";

import { useEffect } from "react";

/**
 * Fires one confetti burst when a confirmed order is shown. `canvas-confetti`
 * is a dynamic `import()` so its code only loads once there's something to
 * celebrate. Skipped under `prefers-reduced-motion` — it's a delight, not
 * information, so there's nothing lost by not animating it.
 */
export function PurchaseConfetti() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    import("canvas-confetti")
      .then(({ default: confetti }) =>
        confetti({ particleCount: 120, spread: 75, origin: { y: 0.6 } }),
      )
      // Decoration that failed to load must not disturb a confirmed order.
      .catch(() => {});
  }, []);

  return null;
}
