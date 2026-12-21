export type FlapDirection = "forward" | "reverse";

export type DashboardSectionId = "brief" | "chart" | "triage" | "audit" | "simulator";

export type TopDestination = DashboardSectionId | "visuals" | "data" | "watchlist";

export const VIEW_EXIT_DURATION_MS = 310;

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Triggers a directional 3D flap exit animation before navigating,
 * jumping instantaneously when the user prefers reduced motion.
 */
export function runFlapTransition(
  activeExit: FlapDirection | null,
  direction: FlapDirection,
  setExitDirection: (dir: FlapDirection | null) => void,
  navigate: () => void
): void {
  if (activeExit !== null) return;
  if (prefersReducedMotion()) {
    navigate();
    return;
  }
  setExitDirection(direction);
  window.setTimeout(navigate, VIEW_EXIT_DURATION_MS);
}
