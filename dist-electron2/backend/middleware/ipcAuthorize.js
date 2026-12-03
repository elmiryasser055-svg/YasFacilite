"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requirePermission = requirePermission;
const errors_1 = require("./errors");
function requirePermission(perm, handler) {
    return async (input, session) => {
        if (session.role === "owner") {
            return handler(input, session);
        }
        if (!session.permissions.includes(perm)) {
            throw new errors_1.ForbiddenError(`لا تملك صلاحية "${perm}".`);
        }
        return handler(input, session);
    };
}
