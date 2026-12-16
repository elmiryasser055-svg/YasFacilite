// backend/lib/excelExport.ts
// YasFacilite — تصدير xlsx.
// 1) exportNewCustomers — قائمة الزبائن الحديثو التسجيل (شهر/سنة التسجيل).
//    كانت سابقًا ETAT BALAYAGE (ملف بنكي) — استُبدلت بطلب المستخدم.

import ExcelJS from "exceljs";
import type { Customer } from "../../db/schema";

// ============================================================
// أنواع
// ============================================================

export interface NewCustomerRow {
  // ISO createdAt للزبون — يُكتب كتاريخ بتنسيق dd/mm/yyyy
  registrationDate: string;
  lastName: string;
  firstName: string;
  ccp: string;
  ccpKey: string;
  phone: string | null;
  address: string | null;
  // من عقود الزبون غير المحذوفة:
  contractsCount: number; // عدد العقود
  monthlyTotal: number; // مجموع الأقساط الشهرية (Σ amount)
  totalAmount: number; // إجمالي المبلغ المقطوع على الدفعات (Σ amount × nbrEcheance)
}

export interface NewCustomersExportParams {
  rows: NewCustomerRow[];
  exportDate: Date; // وقت التصدير
}

// ============================================================
// تصدير الزبائن الحديثو التسجيل
// ============================================================

// يولّد ملف xlsx بقائمة الزبائن المسجّلين خلال الفترة المطلوبة
// (10 أعمدة، ورقة «Nouveaux clients»).
export async function exportNewCustomers(
  params: NewCustomersExportParams
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "YasFacilite";
  wb.created = params.exportDate;

  const ws = wb.addWorksheet("Nouveaux clients");

  // الترويسة (10 أعمدة)
  ws.addRow([
    "Date inscription",
    "NOM",
    "PRENOM",
    "CCP",
    "CLE",
    "Téléphone",
    "Adresse",
    "Nombre de contrats",
    "Mensualité totale",
    "Montant total",
  ]);

  // صف الترويسة بخلفية ملونة وخط أبيض — تمييز واضح للقائمة
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF4472C4" },
  };

  // البيانات
  for (const row of params.rows) {
    ws.addRow([
      new Date(row.registrationDate), // Date inscription (datetime)
      row.lastName, // NOM
      row.firstName, // PRENOM
      row.ccp, // CCP (text, 10 digits)
      row.ccpKey, // CLE
      row.phone ?? "", // Téléphone
      row.address ?? "", // Adresse
      row.contractsCount, // Nombre de contrats (number)
      row.monthlyTotal, // Mensualité totale (number)
      row.totalAmount, // Montant total (number)
    ]);
  }

  // تنسيق: CCP كـ text (للحفاظ على الأصفار البادئة)
  ws.getColumn(4).numFmt = "@"; // CCP

  // تنسيق: تاريخ التسجيل بصيغة dd/mm/yyyy
  ws.getColumn(1).numFmt = "dd/mm/yyyy"; // Date inscription

  // عرض الأعمدة
  ws.getColumn(1).width = 14; // Date inscription
  ws.getColumn(2).width = 20; // NOM
  ws.getColumn(3).width = 20; // PRENOM
  ws.getColumn(4).width = 12; // CCP
  ws.getColumn(5).width = 5; // CLE
  ws.getColumn(6).width = 14; // Téléphone
  ws.getColumn(7).width = 26; // Adresse
  ws.getColumn(8).width = 16; // Nombre de contrats
  ws.getColumn(9).width = 16; // Mensualité totale
  ws.getColumn(10).width = 14; // Montant total

  // تجميد الترويسة
  ws.views = [{ state: "frozen", ySplit: 1 }];

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

// ============================================================
// تصدير عام (للتقارير)
// ============================================================

export async function exportGenericTable(
  sheetName: string,
  headers: string[],
  rows: (string | number | Date | null)[][]
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "YasFacilite";
  wb.created = new Date();

  const ws = wb.addWorksheet(sheetName);
  ws.addRow(headers);
  for (const row of rows) {
    ws.addRow(row);
  }

  // تجميد الترويسة
  ws.views = [{ state: "frozen", ySplit: 1 }];

  // عرض تلقائي للأعمدة
  ws.columns.forEach((col) => {
    col.width = Math.max(...(col.values || []).map((v) => String(v).length)) + 2;
  });

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
