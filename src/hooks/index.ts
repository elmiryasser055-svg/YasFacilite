
export { useIpcQuery, invalidateIpcQuery, invalidateAllIpcQueries, invalidateIpcQueryPrefix } from "./useIpcQuery";
export type { UseIpcQueryOptions, UseIpcQueryResult } from "./useIpcQuery";

export { useIpcMutation } from "./useIpcMutation";
export type { UseIpcMutationOptions, UseIpcMutationResult } from "./useIpcMutation";

export { useTheme } from "./useTheme";

export {
  useCan,
  useCanAny,
  useCanAll,
  usePermissions,
  useRole,
  useIsOwner,
} from "./usePermission";

export { useDebounce } from "./useDebounce";

// —— Motion hooks —— //
// useMotionConfig يجمع reduced + RTL + desktop في استدعاء واحد.
// الـ hooks المفردة (usePrefersReducedMotion, useIsRTL, useIsDesktop)
// تبقى في lib/animations.ts بجانب الـ variants التي تستعملها.
export { useMotionConfig } from "./useMotionConfig";