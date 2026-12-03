"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RateLimitError = exports.BusinessRuleError = exports.NotFoundError = exports.ForbiddenError = exports.UnauthorizedError = exports.ValidationError = exports.AppError = void 0;
// backend/middleware/errors.ts
class AppError extends Error {
}
exports.AppError = AppError;
class ValidationError extends AppError {
    constructor(message = "بيانات مدخلة غير صالحة.") {
        super(message);
    }
}
exports.ValidationError = ValidationError;
class UnauthorizedError extends AppError {
    constructor(message = "الرجاء تسجيل الدخول أولاً.") {
        super(message);
    }
}
exports.UnauthorizedError = UnauthorizedError;
class ForbiddenError extends AppError {
    constructor(message = "لا تملك صلاحية القيام بهذه العملية.") {
        super(message);
    }
}
exports.ForbiddenError = ForbiddenError;
class NotFoundError extends AppError {
    constructor(message = "العنصر المطلوب غير موجود.") {
        super(message);
    }
}
exports.NotFoundError = NotFoundError;
class BusinessRuleError extends AppError {
    constructor(message) {
        super(message);
    }
}
exports.BusinessRuleError = BusinessRuleError;
class RateLimitError extends AppError {
    constructor(message) {
        super(message);
    }
}
exports.RateLimitError = RateLimitError;
