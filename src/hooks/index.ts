// frontend/src/hooks/index.ts
// إعادة تصديار كل الـ hooks من نقطة واحدة.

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
