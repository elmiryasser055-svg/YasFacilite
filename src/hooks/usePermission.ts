// frontend/src/hooks/usePermission.ts
// YasFacilite — hooks صلاحيات للوصول السريع من المكونات.

import { useMemo } from "react";
import { useAuthStore, useCurrentUser } from "../store/authStore";
import type { Permission } from "../lib/permissions";
import {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
} from "../lib/permissions";

// useCan — فحص صلاحية واحدة.
export function useCan(perm: Permission | string): boolean {
  const session = useCurrentUser();
  return useMemo(() => {
    if (!session) return false;
    return hasPermission(session.role, session.permissions, perm);
  }, [session, perm]);
}

// useCanAny — يكفي صلاحية واحدة من القائمة.
export function useCanAny(perms: Array<Permission | string>): boolean {
  const session = useCurrentUser();
  return useMemo(() => {
    if (!session) return false;
    return hasAnyPermission(session.role, session.permissions, perms);
  }, [session, perms]);
}

// useCanAll — يجب امتلاك كل الصلاحيات.
export function useCanAll(perms: Array<Permission | string>): boolean {
  const session = useCurrentUser();
  return useMemo(() => {
    if (!session) return false;
    return hasAllPermissions(session.role, session.permissions, perms);
  }, [session, perms]);
}

// usePermissions — يرجع كل الصلاحيات الفعلية للمستخدم الحالي.
export function usePermissions(): string[] {
  const session = useCurrentUser();
  return useMemo(() => {
    if (!session) return [];
    return session.permissions;
  }, [session]);
}

// useRole — يرجع دور المستخدم الحالي (أو null).
export function useRole() {
  return useAuthStore((s) => s.session?.role ?? null);
}

// useIsOwner — يرجع true إذا كان المستخدم مالكًا.
export function useIsOwner(): boolean {
  const role = useRole();
  return role === "owner";
}
