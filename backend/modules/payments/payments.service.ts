// backend/modules/payments/payments.service.ts
import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { payments, customers } from "../../../db/schema";
import { logChange, generateUuid } from "../../lib/sync";
import { NotFoundError } from "../../middleware/errors";
import type { Session } from "../../lib/auth";
import type { CreatePaymentInput } from "./payments.schema";

// توليد رقم إيصال: REC-YYYY-NNNN
function generateReceiptNumber(storeId: number): string {
  const year = new Date().getFullYear();
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, "0");
  return `REC-${year}-${storeId}-${random}`;
}

export async function createPayment(input: CreatePaymentInput, session: Session) {
  const db = getDb();

  // التحقق من الزبون
  const customer = db
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.id, input.customerId),
        eq(customers.storeId, session.storeId),
        isNull(customers.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!customer) {
    throw new NotFoundError("الزبون غير موجود.");
  }

  const uuid = generateUuid();
  const receiptNumber = generateReceiptNumber(session.storeId);

  const created = db
    .insert(payments)
    .values({
      uuid,
      storeId: session.storeId,
      customerId: input.customerId,
      contractItemId: input.contractItemId ?? null,
      installmentId: input.installmentId ?? null,
      amount: input.amount,
      paymentMethod: input.paymentMethod,
      paymentDate: input.paymentDate,
      receiptNumber,
      notes: input.notes ?? null,
      createdBy: session.userId,
      deviceId: session.deviceId ?? null,
    })
    .returning().get();

  logChange({
    tx: db,
    uuid,
    tableName: "payments",
    operation: "insert",
    data: created,
    session,
  });

  return created;
}

export async function getPaymentsByCustomer(
  customerId: number,
  session: Session
) {
  const db = getDb();
  return db
    .select()
    .from(payments)
    .where(
      and(
        eq(payments.storeId, session.storeId),
        eq(payments.customerId, customerId),
        isNull(payments.deletedAt)
      )
    )
    .orderBy(payments.paymentDate)
    .all();
}

