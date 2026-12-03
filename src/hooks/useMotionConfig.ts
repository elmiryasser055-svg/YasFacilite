
import {
  usePrefersReducedMotion,
  useIsRTL,
  useIsDesktop,
} from "../lib/animations";

export function useMotionConfig() {
  const reduced = usePrefersReducedMotion();
  const isRTL = useIsRTL();
  const isDesktop = useIsDesktop();
  return { reduced, isRTL, isDesktop };
}