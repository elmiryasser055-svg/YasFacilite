// backend/modules/debits/debits.service.ts
// الدورة الشهرية: شاشة الأقساط + تصدير BALAYAGE + استيراد RETOUR.
// هذا هو قلب الدورة الشهرية لـ YasFacilite.

import { eq, and, isNull, count, sql } from "drizzle-orm";
import fs from "node:fs";
import path from "node:path";
import { app, dialog } from "electron";
import { getDb } from "../../lib/db";
import {
  installments,
  contractItems,
  customers,
  stores,
  contracts,
} from "../../../db/schema";
import { exportBalayage } from "../../lib/excelExport";
import { fromDisplay, fromIso } from "../../lib/dateUtils";
import { logChange } from "../../lib/sync";
import { NotFoundError, BusinessRuleError } from "../../middleware/errors";
import { logger } from "../../lib/logger";
import type { Session } from "../../lib/auth";
import type {
  GetMonthlyDebitsInput,
  ExportBalayageInput,
  ImportRetourInput,
} from "./debits.schema";

// ============================================================
// getMonthly — شاشة اقتطاعات الشهر
// ============================================================

export async function getMonthlyDebits(
  input: GetMonthlyDebitsInput,
  session: Session
) {
  const db = getDb();
  const whereClause = and(
    eq(installments.storeId, session.storeId),
    eq(installments.jourPrel, input.jourPrel),
    eq(installments.dueMonth, input.month),
    eq(installments.dueYear, input.year)
  );

  const [rows, totalResult] = await Promise.all([
    db
      .select()
      .from(installments)
      .where(whereClause)
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize)
      .orderBy(installments.customerNameSnapshot)
      .all(),
    db.select({ value: count() }).from(installments).where(whereClause).all(),
  ]);

  const total = totalResult[0]?.value ?? 0;
  return {
    items: rows,
    total,
    page: input.page,
    pageSize: input.pageSize,
    totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
  };
}

// ============================================================
// exportBalayage — تصدير ETAT BALAYAGE بصيغة xlsx
// ============================================================

export async function exportBalayageFile(
  input: ExportBalayageInput,
  session: Session
): Promise<{ filePath: string; rowCount: number }> {
  const db = getDb();

  // قراءة المحل
  const store = db
    .select()
    .from(stores)
    .where(eq(stores.id, session.storeId))
    .limit(1)
    .all()[0];

  if (!store) {
    throw new NotFoundError("المحل غير موجود.");
  }

  // فلترة بنود العقد بشهر+سنة ddebut + jour_prel
  // مصدر البيانات: contract_items (ليس installments) — كل بند = صف
  const monthStr = String(input.month).padStart(2, "0");
  const yearStr = String(input.year);

  const items = db
    .select()
    .from(contractItems)
    .where(
      and(
        eq(contractItems.storeId, session.storeId),
        eq(contractItems.jourPrel, input.jourPrel),
        eq(contractItems.status, "active"),
        isNull(contractItems.deletedAt),
        sql`strftime('%m', ${contractItems.ddebut}) = ${monthStr}`,
        sql`strftime('%Y', ${contractItems.ddebut}) = ${yearStr}`
      )
    )
    .all();

  if (items.length === 0) {
    throw new BusinessRuleError(
      "لا توجد بنود عقد مطابقة لهذا الشهر والفئة."
    );
  }

  // قراءة الزبائن المرتبطين
  const customerIds = [...new Set(items.map((i) => i.contractId))];
  const customerMap = new Map<number, any>();

  // لكل بند، نقرأ العقد → الزبون
  for (const item of items) {
    const contract = db
      .select()
      .from(contracts)
      .where(eq(contracts.id, item.contractId))
      .limit(1)
      .all()[0];

    if (contract) {
      const customer = db
        .select()
        .from(customers)
        .where(eq(customers.id, contract.customerId))
        .limit(1)
        .all()[0];

      if (customer) {
        customerMap.set(item.id, customer);
      }
    }
  }

  // بناء صفوف التصدير
  const rows = items.map((item) => {
    const customer = customerMap.get(item.id);
    return {
      customer: {
        ccp: customer.ccp,
        ccpKey: customer.ccpKey,
        lastName: customer.lastName,
        firstName: customer.firstName,
      },
      contractItem: {
        amount: item.amount,
        ddebut: item.ddebut,
        dfin: item.dfin,
        nbrEcheance: item.nbrEcheance,
        jourPrel: item.jourPrel,
        reference: item.reference,
      },
      store: {
        ccp: store.ccp,
        ccpKey: store.ccpKey,
      },
    };
  });

  // تصدير
  const buffer = await exportBalayage({
    rows,
    exportDate: new Date(),
  });

  // حفظ الملف (dialog للمستخدم يختار المسار)
  const result = await dialog.showSaveDialog({
    title: "حفظ ETAT BALAYAGE",
    defaultPath: path.join(
      app.getPath("documents"),
      `ETAT_BALAYAGE_${input.month}_${input.year}_${input.jourPrel === 10 ? "J10" : "J30"}.xlsx`
    ),
    filters: [{ name: "Excel", extensions: ["xlsx"] }],
  });

  if (result.canceled || !result.filePath) {
    throw new BusinessRuleError("تم إلغاء التصدير.");
  }

  fs.writeFileSync(result.filePath, buffer);
  logger.info(`[debits] تصدير BALAYAGE: ${result.filePath} (${rows.length} صف)`);

  return { filePath: result.filePath, rowCount: rows.length };
}

// ============================================================
// importRetour — استيراد ملف RETOUR ومطابقة الأقساط
// ============================================================

export async function importRetourFile(
  input: ImportRetourInput,
  session: Session
) {
  const db = getDb();

  // قراءة الملف
  if (!fs.existsSync(input.filePath)) {
    throw new NotFoundError("ملف RETOUR غير موجود.");
  }

  const content = fs.readFileSync(input.filePath, "utf-8");
  const lines = content.split("\n").filter((l) => l.trim().length >= 61);

  const result = {
    matched: 0,
    deducted: 0,
    accountClosed: 0,
    opposition: 0,
    rejected: 0,
    unmatched: 0,
    parseErrors: 0,
  };

  // نسخة احتياطية قبل الاستيراد
  const { backupDatabase } = await import("../../lib/backup");
  const dbPath = process.env.DB_PATH || "";
  if (dbPath) {
    backupDatabase(dbPath, "before-retour-import");
  }

  for (const line of lines) {
    const parsed = parseRetourLine(line);
    if (!parsed) {
      result.parseErrors++;
      continue;
    }

    // المطابقة بالكومبو الثلاثي: CCP + Amount + Month/Year
    const pendingInstallments = db
      .select()
      .from(installments)
      .where(
        and(
          eq(installments.storeId, session.storeId),
          eq(installments.customerCcpSnapshot, parsed.ccp),
          eq(installments.amount, parsed.amount),
          eq(installments.dueMonth, parsed.month),
          eq(installments.dueYear, parsed.year),
          eq(installments.status, "pending")
        )
      )
      .all();

    if (pendingInstallments.length === 0) {
      result.unmatched++;
      continue;
    }

    // إذا تطابق عدة أقساط (نفس CCP + مبلغ + شهر):
    // - إذا كلها نفس الحالة → حدّثها جميعًا
    // - إذا حالات مختلفة → علّمها للمراجعة (نحدّث بالحالة الأكثر شيوعًا)
    for (const inst of pendingInstallments) {
      db.update(installments)
        .set({
          status: parsed.status,
          posteReference: parsed.reference,
          processedAt: new Date().toISOString(),
          processedDate: parsed.dateStr,
          updatedAt: new Date().toISOString(),
          version: inst.version + 1,
        })
        .where(eq(installments.id, inst.id))
        .run();

      logChange({
        tx: db,
        uuid: inst.uuid,
        tableName: "installments",
        operation: "update",
        data: {
          ...inst,
          status: parsed.status,
          posteReference: parsed.reference,
          processedAt: new Date().toISOString(),
        },
        session,
      });

      result.matched++;
      switch (parsed.status) {
        case "deducted":
          result.deducted++;
          break;
        case "account_closed":
          result.accountClosed++;
          break;
        case "opposition":
          result.opposition++;
          break;
        case "rejected":
          result.rejected++;
          break;
      }
    }
  }

  logger.info(
    `[debits] استيراد RETOUR: matched=${result.matched}, unmatched=${result.unmatched}, errors=${result.parseErrors}`
  );

  return result;
}

// ============================================================
// parseRetourLine — تحليل سطر RETOUR (82 حرف ثابت)
// ============================================================

interface ParsedRetourLine {
  ccp: string;
  amount: number;
  month: number;
  year: number;
  dateStr: string;
  reference: string;
  status:
    | "deducted"
    | "account_closed"
    | "opposition"
    | "rejected";
}

function parseRetourLine(line: string): ParsedRetourLine | null {
  if (line.length < 82) return null;

  const ccp = line.substring(0, 10);
  const nameOrStatus = line.substring(10, 37).trim();
  const amountStr = line.substring(37, 51);
  const dateStr = line.substring(51, 61);
  // storeCcp = line.substring(61, 71); // غير مستخدم للمطابقة
  const reference = line.substring(71, 82).trim();

  const amount = parseFloat(amountStr);
  if (isNaN(amount)) return null;

  // تحليل التاريخ dd/mm/yyyy
  const dateParts = dateStr.split("/");
  if (dateParts.length !== 3) return null;

  const day = parseInt(dateParts[0], 10);
  const month = parseInt(dateParts[1], 10);
  const year = parseInt(dateParts[2], 10);

  if (isNaN(day) || isNaN(month) || isNaN(year)) return null;
  if (month < 1 || month > 12) return null;

  // كشف الحالة من حقل الاسم
  const upper = nameOrStatus.toUpperCase();
  let status: ParsedRetourLine["status"];

  if (upper.includes("COMPTE") && upper.includes("CLOTURE")) {
    status = "account_closed";
  } else if (upper.includes("OPPOSITION")) {
    status = "opposition";
  } else if (upper.includes("REJET")) {
    status = "rejected";
  } else {
    status = "deducted"; // اسم عادي = مقتطع بنجاح
  }

  return {
    ccp,
    amount,
    month,
    year,
    dateStr,
    reference,
    status,
  };
}

// ============================================================
// updateInstallmentStatus — تحديث حالة قسط يدويًا
// ============================================================

export async function updateInstallmentStatus(
  installmentId: number,
  status: string,
  session: Session
): Promise<{ success: true }> {
  const db = getDb();
  const inst = db
    .select()
    .from(installments)
    .where(
      and(
        eq(installments.id, installmentId),
        eq(installments.storeId, session.storeId)
      )
    )
    .limit(1)
    .all()[0];

  if (!inst) {
    throw new NotFoundError("القسط غير موجود.");
  }

  db.update(installments)
    .set({
      status: status as any,
      updatedAt: new Date().toISOString(),
      version: inst.version + 1,
    })
    .where(eq(installments.id, installmentId))
    .run();

  logChange({
    tx: db,
    uuid: inst.uuid,
    tableName: "installments",
    operation: "update",
    data: { ...inst, status },
    session,
  });

  return { success: true };
}

