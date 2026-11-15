// backend/middleware/ipcAuthorize.ts
import type { Session } from "../lib/auth";
import type { Permission } from "../lib/permissions";
import { ForbiddenError } from "./errors";

export function requirePermission<TInput, TOutput>(
  perm: Permission,
  handler: (input: TInput, session: Session) => Promise<TOutput>
) {
  return async (input: TInput, session: Session): Promise<TOutput> => {
    if (session.role === "owner") {
      return handler(input, session);
    }
    if (!session.permissions.includes(perm)) {
      throw new ForbiddenError(`لا تملك صلاحية "${perm}".`);
    }
    return handler(input, session);
  };
}

