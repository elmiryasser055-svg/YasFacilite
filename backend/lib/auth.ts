// backend/lib/auth.ts
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Permission } from "./permissions";

const SALT_ROUNDS = 12;

export interface Session {
  token: string;
  userId: number;
  role: "owner" | "cashier";
  permissions: Permission[];
  storeId: number;
  deviceId?: number;
  lastActivityAt: number;
}

let ipcSession: Session | null = null;
const httpSessionStorage = new AsyncLocalStorage<Session>();

export async function hashPassword(plain: string) {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}

export function createSession(
  userId: number,
  role: "owner" | "cashier",
  permissions: Permission[],
  storeId: number = 0,
  deviceId?: number
): Session {
  ipcSession = {
    token: randomUUID(),
    userId,
    role,
    permissions,
    storeId,
    deviceId,
    lastActivityAt: Date.now(),
  };
  return ipcSession;
}

export function getCurrentSession(): Session | null {
  const httpSession = httpSessionStorage.getStore();
  if (httpSession) {
    const idle = Date.now() - httpSession.lastActivityAt;
    if (8 * 60 * 60 * 1000 > 0 && idle > 8 * 60 * 60 * 1000) return null;
    return httpSession;
  }
  return ipcSession;
}

export function touchSession() {
  const httpSession = httpSessionStorage.getStore();
  if (httpSession) {
    httpSession.lastActivityAt = Date.now();
    return;
  }
  if (ipcSession) ipcSession.lastActivityAt = Date.now();
}

export function clearSession() {
  ipcSession = null;
}

export function runWithHttpSession<T>(
  session: Session,
  fn: () => Promise<T>
): Promise<T> {
  return httpSessionStorage.run(session, fn);
}

