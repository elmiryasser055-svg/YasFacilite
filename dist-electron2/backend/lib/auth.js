"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashPassword = hashPassword;
exports.verifyPassword = verifyPassword;
exports.createSession = createSession;
exports.getCurrentSession = getCurrentSession;
exports.touchSession = touchSession;
exports.clearSession = clearSession;
exports.runWithHttpSession = runWithHttpSession;
// backend/lib/auth.ts
const bcrypt_1 = __importDefault(require("bcrypt"));
const node_crypto_1 = require("node:crypto");
const node_async_hooks_1 = require("node:async_hooks");
const SALT_ROUNDS = 12;
let ipcSession = null;
const httpSessionStorage = new node_async_hooks_1.AsyncLocalStorage();
async function hashPassword(plain) {
    return bcrypt_1.default.hash(plain, SALT_ROUNDS);
}
async function verifyPassword(plain, hash) {
    return bcrypt_1.default.compare(plain, hash);
}
function createSession(userId, role, permissions, storeId = 0, deviceId) {
    ipcSession = {
        token: (0, node_crypto_1.randomUUID)(),
        userId,
        role,
        permissions,
        storeId,
        deviceId,
        lastActivityAt: Date.now(),
    };
    return ipcSession;
}
function getCurrentSession() {
    const httpSession = httpSessionStorage.getStore();
    if (httpSession) {
        const idle = Date.now() - httpSession.lastActivityAt;
        if (8 * 60 * 60 * 1000 > 0 && idle > 8 * 60 * 60 * 1000)
            return null;
        return httpSession;
    }
    return ipcSession;
}
function touchSession() {
    const httpSession = httpSessionStorage.getStore();
    if (httpSession) {
        httpSession.lastActivityAt = Date.now();
        return;
    }
    if (ipcSession)
        ipcSession.lastActivityAt = Date.now();
}
function clearSession() {
    ipcSession = null;
}
function runWithHttpSession(session, fn) {
    return httpSessionStorage.run(session, fn);
}
