// backend/lib/excelExport.ts
// YasFacilite — تصدير xlsx.
// exportBalayage — ملف ETAT BALAYAGE بصيغة xlsx (14 عمودًا، ورقة Feuil1)
//    بنفس أعمدة الملف السابق تمامًا (CompteA/CLE/NOM/PRENOM/MontantVo/
//    CompteB/CLE/DDebut/DFin/Date Creation/Mois Traite/Nbr echeance/
//    Jour Prel/Reference) — لكن بياناته الآن الزبائن الجدد الذين بدأوا
//    عقودهم في الشهر المحدد (بطلب المستخدم)، والاختيار يتم في
//    debits.service.ts (collectNewCustomersBalayageRows).

import ExcelJS from "exceljs";
import { toDisplay } from "./dateUtils";
import type { ContractItem, Customer, Store } from "../../db/schema";

// ============================================================
// أنواع
// ============================================================

export interface BalayageRow {
  customer: Pick<Customer, "ccp" | "ccpKey" | "lastName" | "firstName">;
  contractItem: Pick<
    ContractItem,
    | "amount"
    | "ddebut"
    | "dfin"
    | "nbrEcheance"
    | "jourPrel"
    | "reference"
  >;
  store: Pick<Store, "ccp" | "ccpKey">;
}

export interface BalayageExportParams {
  rows: BalayageRow[];
  exportDate: Date; // وقت التصدير (Date Creation)
}

// ============================================================
// تصدير ETAT BALAYAGE (الزبائن الجدد — بدأوا عقودهم في الشهر المحدد)
// ============================================================

// يولّد ملف xlsx بنفس تنسيق الملف السابق (14 عمود، ورقة Feuil1).
export async function exportBalayage(
  params: BalayageExportParams
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "YasFacilite";
  wb.created = params.exportDate;

  const ws = wb.addWorksheet("Feuil1");

  // الترويسة (14 عمود — مطابق للملف السابق)
  ws.addRow([
    "CompteA",
    "CLE",
    "NOM",
    "PRENOM",
    "MontantVo",
    "CompteB",
    "CLE",
    "DDebut",
    "DFin",
    "Date Creation",
    "Mois Traite",
    "Nbr echeance",
    "Jour Prel",
    "Reference",
  ]);

  // البيانات
  for (const row of params.rows) {
    const { customer, contractItem, store } = row;
    const ddebutDate = new Date(contractItem.ddebut);

    ws.addRow([
      customer.ccp, // CompteA (text, 10 digits)
      customer.ccpKey, // CLE (customer key)
      customer.lastName, // NOM
      customer.firstName, // PRENOM
      contractItem.amount, // MontantVo (number)
      store.ccp, // CompteB (store/category CCP)
      store.ccpKey, // CLE (store/category key)
      ddebutDate, // DDebut (datetime)
      contractItem.dfin, // DFin (string dd/mm/yyyy)
      params.exportDate, // Date Creation (datetime)
      0, // Mois Traite (always 0 at export)
      contractItem.nbrEcheance, // Nbr echeance
      contractItem.jourPrel, // Jour Prel (10 or 30)
      contractItem.reference, // Reference (FP format)
    ]);
  }

  // تنسيق: CCP كـ text (للحفاظ على الأصفار البادئة)
  ws.getColumn(1).numFmt = "@"; // CompteA
  ws.getColumn(6).numFmt = "@"; // CompteB

  // تنسيق: التواريخ بصيغة dd/mm/yyyy
  ws.getColumn(8).numFmt = "dd/mm/yyyy"; // DDebut
  ws.getColumn(10).numFmt = "dd/mm/yyyy"; // Date Creation

  // عرض الأعمدة
  ws.getColumn(1).width = 12; // CompteA
  ws.getColumn(2).width = 5; // CLE
  ws.getColumn(3).width = 20; // NOM
  ws.getColumn(4).width = 20; // PRENOM
  ws.getColumn(5).width = 12; // MontantVo
  ws.getColumn(6).width = 12; // CompteB
  ws.getColumn(7).width = 5; // CLE
  ws.getColumn(8).width = 12; // DDebut
  ws.getColumn(9).width = 12; // DFin
  ws.getColumn(10).width = 14; // Date Creation
  ws.getColumn(11).width = 12; // Mois Traite
  ws.getColumn(12).width = 14; // Nbr echeance
  ws.getColumn(13).width = 10; // Jour Prel
  ws.getColumn(14).width = 16; // Reference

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
