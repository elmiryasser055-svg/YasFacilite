"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withValidation = withValidation;
const errors_1 = require("./errors");
function withValidation(schema, handler) {
    return async (rawInput) => {
        const result = schema.safeParse(rawInput);
        if (!result.success) {
            throw new errors_1.ValidationError(result.error.errors?.[0]?.message || "بيانات مدخلة غير صالحة.");
        }
        return handler(result.data);
    };
}
