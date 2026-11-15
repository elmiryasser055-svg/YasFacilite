// backend/middleware/ipcValidate.ts
import type { ZodType, z } from "zod";
import { ValidationError } from "./errors";

export function withValidation<TSchema extends ZodType<any, any, any>, TOutput>(
  schema: TSchema,
  handler: (input: z.output<TSchema>) => Promise<TOutput>
) {
  return async (rawInput: unknown): Promise<TOutput> => {
    const result = schema.safeParse(rawInput);
    if (!result.success) {
      throw new ValidationError(
        result.error.errors?.[0]?.message || "بيانات مدخلة غير صالحة."
      );
    }
    return handler(result.data);
  };
}

