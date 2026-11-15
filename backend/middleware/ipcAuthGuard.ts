// backend/middleware/ipcAuthGuard.ts
import { getCurrentSession, touchSession, type Session } from "../lib/auth";
import { UnauthorizedError } from "./errors";

export function requireAuth<TInput, TOutput>(
  handler: (input: TInput, session: Session) => Promise<TOutput>
) {
  return async (input: TInput): Promise<TOutput> => {
    const session = getCurrentSession();
    if (!session) {
      throw new UnauthorizedError();
    }
    touchSession();
    return handler(input, session);
  };
}

