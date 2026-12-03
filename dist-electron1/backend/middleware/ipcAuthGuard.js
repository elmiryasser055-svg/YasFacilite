"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAuth = requireAuth;
// backend/middleware/ipcAuthGuard.ts
const auth_1 = require("../lib/auth");
const errors_1 = require("./errors");
function requireAuth(handler) {
    return async (input) => {
        const session = (0, auth_1.getCurrentSession)();
        if (!session) {
            throw new errors_1.UnauthorizedError();
        }
        (0, auth_1.touchSession)();
        return handler(input, session);
    };
}
