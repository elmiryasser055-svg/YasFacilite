// scripts/seed.ts
// YasFacilite — Seed لبيانات تجريبية واقعية.
// مطابق لـ db/schema.ts v1.0 (standalone، لا change_log sync فعلي).
//
// يُنشئ:
//   - 1 محل (store) بكامل بياناته
//   - 1 جهاز (device) — الجهاز الرئيسي للمحل
//   - 3 مستخدمين: owner + 2 cashier (بدور وتراخيص مختلفة)
//   - 30 زبونًا ببيانات جزائرية واقعية (أسماء + CCP + مفاتيح + هواتف + عناوين)
//   - 15 منتجًا (أجهزة كهرومنزلية) بأسعار تكلفة وبيع مقترحة
//   - ~45 عقدًا موزّعة على سنتين (2025/2026) عبر 2026
//   - ~90 بند عقد (1-3 بنود لكل عقد) — كل بند يولّد أقساطه تلقائيًا
//   - دفعات نقدية عشوائية على بعض الأقساط
//   - إعدادات (لغة، سمة، مسار النسخ الاحتياطي)
//   - تسلسلات المراجع لكل (store, year)
//
// الاستخدام:
//   npm run db:seed   (يستدعي: tsx scripts/seed.ts)
//
// ملاحظات:
//   - Idempotent على مستوى المحل: يتحقق من وجود owner قبل البدء.
//     أعد تشغيله بعد حذف app.sqlite لو أردت بيانات نظيفة.
//   - يكتب change_log لكل عملية (للـ audit + جاهزية v1.1) لكن syncedAt=null.
//   - كلمات مرور المستخدمين: بـ bcrypt 12 rounds (متزامن — bcrypt.hashSync).
//     الـ owner: admin1234  |  cashier1: cash1234  |  cashier2: cash5678
//   - كل المنطق داخل async function main() — متوافق مع CJS و ESM على حد سواء
//     (لا top-level await)، يعمل تحت tsx في مشاريع CommonJS.
//
// جميع التواريخ بـ ISO (yyyy-mm-dd) كما يتوقع db.ts.

import "dotenv/config";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { and, eq } from "drizzle-orm";
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import * as schema from "../db/schema";
import { addMonths, format, parse } from "date-fns";
import {
  computeDFin,
  generateDueDates,
  toIso,
  padCcp,
  normalizeCcp,
  getMonthYear,
} from "../backend/lib/dateUtils";

// ============================================================
// ثوابت البيئة (تُقرأ قبل فتح DB)
// ============================================================

const DB_PATH =
  process.env.DB_PATH ||
  // مطابق لما يضبطه main.ts في Electron: userData/yasfacilite.sqlite
  // عند تشغيل السكريبت من جذر المشروع بدون DB_PATH، نلجأ لمجلد محلي.
  "C:/Users/Hp/AppData/Roaming/yasfacilite/app.sqlite";

const SALT_ROUNDS = 12;

// تاريخ مرجعي للـ Seed: نستعمل تاريخ اليوم لكنه قابل للتثبيت لإعادة إنتاج النتيجة.
const SEED_TODAY = process.env.SEED_TODAY
  ? parse(process.env.SEED_TODAY, "yyyy-MM-dd", new Date())
  : new Date();

const SEED_YEAR = SEED_TODAY.getFullYear();

// ============================================================
// أدوات مساعدة (دوال خالصة — لا تلمس DB)
// ============================================================

function uuid(): string {
  return randomUUID();
}

function nowIso(): string {
  return new Date().toISOString();
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// يولّد CCP واقعيًا: 10 أرقام بأصفار بادئة + مفتاح (1-2 رقم).
function randomCcp(): { ccp: string; ccpKey: string } {
  const raw = String(randomInt(100000, 9999999999));
  const ccp = padCcp(raw); // ضمان 10 أرقام
  const ccpKey = String(randomInt(1, 99));
  return { ccp, ccpKey };
}

function randomPhone(): string {
  const prefix = pick(["05", "06", "07"]);
  const rest = String(randomInt(10000000, 99999999));
  return `${prefix}${rest}`;
}

// كتابة change_log (نفس منطق backend/lib/sync.ts logChange)
type SessionLike = {
  storeId: number;
  deviceId: number | null;
  role: "owner" | "cashier";
  permissions: string[];
  token: string;
  userId: number;
  lastActivityAt: number;
};

interface UserSpec {
  username: string;
  fullName: string;
  role: "owner" | "cashier";
  permissions: string[];
  password: string;
}

interface ProductSpec {
  name: string;
  category: string;
  costPrice: number;
  suggestedPrice: number;
  description: string;
}

// قائمة الصلاحيات مطابقة لـ backend/lib/permissions.ts
const DEFAULT_CASHIER_PERMS = [
  "customers.view",
  "customers.create",
  "customers.update",
  "products.view",
  "contracts.view",
  "contracts.create",
  "contracts.update",
  "debits.view",
  "debits.exportBalayage",
  "print.view",
  "payments.view",
  "payments.create",
  "reports.view",
];

const FULL_CASHIER_PERMS = [
  ...DEFAULT_CASHIER_PERMS,
  "customers.delete",
  "products.create",
  "products.update",
  "products.delete",
  "contracts.delete",
  "debits.importRetour",
  "reports.profitView",
];

const userSpecs: UserSpec[] = [
  {
    username: "admin",
    fullName: "محمد الأمين بن عيسى",
    role: "owner",
    permissions: [], // owner يتجاوز فحص الصلاحيات — يملك كل شيء
    password: "admin1234",
  },
  {
    username: "cashier1",
    fullName: "أمين حمدي",
    role: "cashier",
    permissions: DEFAULT_CASHIER_PERMS,
    password: "cash1234",
  },
  {
    username: "cashier2",
    fullName: "سفيان مرابط",
    role: "cashier",
    permissions: FULL_CASHIER_PERMS,
    password: "cash5678",
  },
];

const productSpecs: ProductSpec[] = [
  {
    name: "ثلاجة LG 440 لتر Inverter",
    category: "ثلاجات",
    costPrice: 85000,
    suggestedPrice: 119000,
    description: "ثلاجة LG لا فروست 440 لتر بتقنية Inverter موفّرة للطاقة.",
  },
  {
    name: "غسالة Samsung 9kg EcoBubble",
    category: "غسالات",
    costPrice: 62000,
    suggestedPrice: 89000,
    description: "غسالة سامسونغ 9 كغ أمامية مع تقنية EcoBubble وسرعة 1400.",
  },
  {
    name: 'تلفاز Samsung 55" Smart 4K',
    category: "تلفازات",
    costPrice: 78000,
    suggestedPrice: 109000,
    description: "تلفاز سامسونغ 55 بوصة Smart 4K UHD مع Tizen OS.",
  },
  {
    name: "تكييف LG 12000 BTU Inverter",
    category: "تكييف",
    costPrice: 95000,
    suggestedPrice: 134000,
    description: "تكييف LG 12000 وحدة سبليت Inverter بارد/ساخن.",
  },
  {
    name: "ميكروويف Bosch 25L",
    category: "مطبخ",
    costPrice: 28000,
    suggestedPrice: 39000,
    description: "ميكروويف بوش 25 لتر بشبكة ولوحة رقمية.",
  },
  {
    name: "ثلاجة Bosch 360 لتر No Frost",
    category: "ثلاجات",
    costPrice: 72000,
    suggestedPrice: 99000,
    description: "ثلاجة بوش 360 لتر لا فروست بسطحين.",
  },
  {
    name: "غسالة Ariston 7kg",
    category: "غسالات",
    costPrice: 48000,
    suggestedPrice: 67000,
    description: "غسالة أريستون 7 كغ أمامية بسرعة 1200.",
  },
  {
    name: 'تلفاز LG 43" Full HD',
    category: "تلفازات",
    costPrice: 45000,
    suggestedPrice: 62000,
    description: "تلفاز LG 43 بوصة فول إتش دي سمارت.",
  },
  {
    name: "تكييف Samsung 18000 BTU",
    category: "تكييف",
    costPrice: 110000,
    suggestedPrice: 149000,
    description: "تكييف سامسونغ 18000 وحدة سبليت Inverter.",
  },
  {
    name: "فرن كهربائي Tefal 60L",
    category: "مطبخ",
    costPrice: 35000,
    suggestedPrice: 49000,
    description: "فرن كهربائي تيفال 60 لتر بشواية ومروحة.",
  },
  {
    name: "خلاط Braun Multiquick",
    category: "مطبخ",
    costPrice: 12000,
    suggestedPrice: 18000,
    description: "خلاط براون 800 واط مع 5 ملحقات.",
  },
  {
    name: "مكنسة كهربائية Philips 2000W",
    category: "تنظيف",
    costPrice: 18000,
    suggestedPrice: 26000,
    description: "مكنسة فيليبس 2000 واط بدون كيس.",
  },
  {
    name: "آلة قهوة Nespresso Vertuo",
    category: "مطبخ",
    costPrice: 32000,
    suggestedPrice: 45000,
    description: "آلة قهوة نسبريسو فيرتو بلاس مع 12 كبسولة.",
  },
  {
    name: "مدفأة كهربائية Supra 2000W",
    category: "تدفئة",
    costPrice: 15000,
    suggestedPrice: 22000,
    description: "مدفأة كهربائية سوبرا 2000 واط 3 سرعات.",
  },
  {
    name: "ثلاجة Toshiba 515 لتر Side-by-Side",
    category: "ثلاجات",
    costPrice: 105000,
    suggestedPrice: 145000,
    description: "ثلاجة توشيبا 515 لتر جانب-بجانب No Frost Inverter.",
  },
];

const firstNames = [
  "محمد", "أحمد", "يوسف", "عبد القادر", "كريم", "رشيد", "سمير", "بلال",
  "إسحاق", "عمر", "سفيان", "وليد", "نبيل", "خالد", "إلياس", "أمين",
  "فاطمة", "خديجة", "عائشة", "زينب", "سارة", "نور الهدى", "أمينة", "ليلى",
  "هدى", "مريم", "كوثر", "رحمة", "بثينة", "شيماء",
];

const lastNames = [
  "بن عيسى", "حمدي", "مرابط", "زروقي", "بلحاج", "بوزيد", "خليفي", "عمراني",
  "سعداوي", "بن يحيى", "حمداني", "بوزلام", "مزياني", "العايب", "قلش",
  "شريف", "بن صالح", "بركة", "ديدي", "مرزوق", "لازهري", "حداد",
  "صحراوي", "بن حمّو", "محمد علي", "كردة", "بوقرة", "خليفة", "بن عمار",
];

const wilayas = [
  "الجزائر العاصمة", "وهران", "قسنطينة", "عنابة", "سطيف", "البليدة",
  "باتنة", "بجاية", "تيزي وزو", "تلمسان",
];

const statuses: ("active" | "completed" | "cancelled")[] = [
  "active",
  "active",
  "active",
  "active",
  "completed",
  "cancelled", // ~10% ملغاة
];

// ============================================================
// المنطق الرئيسي — كله داخل async function main()
// (لا top-level await — متوافق مع CJS/ESM)
// ============================================================

async function main(): Promise<void> {
  // ضمان UTF-8 على stdout/stderr (خصوصًا على Windows حيث قد يكون Latin1).
  // آمن على كل المنصات — لا يؤثر على البيانات، فقط على ترميز الطباعة.
  try {
    process.stdout.setDefaultEncoding("utf8");
    process.stderr.setDefaultEncoding("utf8");
  } catch {
    // تجاهل — في بعض البيئات المقيدة لا يُسمح بتغيير الترميز.
  }

  console.log(`[seed] DB_PATH = ${DB_PATH}`);
  console.log(`[seed] SEED_TODAY = ${format(SEED_TODAY, "yyyy-MM-dd")}`);
  console.log("[seed] بدء الإدخال...");

  // --------------------------------------------------------
  // فتح DB
  // --------------------------------------------------------
  const sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  const db: BetterSQLite3Database<typeof schema> = drizzle(sqlite, {
    schema,
  });

  // --------------------------------------------------------
  // 0. التحقق من Idempotency (مع دعم SEED_RESET=1)
  // --------------------------------------------------------
  // SEED_RESET=1: افرغ كل الجداول وأعد التهيئة قسرًا (بدل الحذف اليدوي
  // لملف app.sqlite). مفيد عند تطوير السكريبت أو تجربة بيانات جديدة.
  const seedReset = process.env.SEED_RESET === "1";

  const existingOwnerCount = sqlite
    .prepare(`SELECT COUNT(*) AS c FROM users WHERE role = ? AND is_active = 1`)
    .get("owner") as { c: number };

  if (existingOwnerCount.c > 0 && !seedReset) {
    console.log(
      "[seed] يوجد مالك بالفعل — النظام مُهيّأ."
    );
    console.log(
      "[seed] لإعادة التهيئة: SEED_RESET=1 npm run db:seed  (أو احذف app.sqlite)."
    );
    sqlite.close();
    process.exit(0);
  }

  if (seedReset) {
    console.log("[seed] SEED_RESET=1 — تفريغ كل الجداول...");
    // عطّل foreign_keys مؤقتًا حتى لا يفشل DELETE بسبب القيود المرجعية.
    sqlite.pragma("foreign_keys = OFF");
    // قائمة الجداول بترتيب آمن (الأقساط قبل البنود قبل العقود قبل الزبائن...).
    // نعتمد وجود الجدول قبل محاولته (IF EXISTS) لأن بعضها قد لا يُنشأ بعد.
    const tablesToWipe = [
      "installments",
      "payments",
      "contract_items",
      "contracts",
      "products",
      "customers",
      "reference_sequences",
      "users",
      "devices",
      "stores",
      "change_log",
      "audit_log",
      "license_table",
      "app_settings",
      "schema_migrations",
    ];
    for (const t of tablesToWipe) {
      sqlite.exec(`DELETE FROM "${t}";`);
    }
    // إعادة ضبط auto-increment لكل sqlite_sequence (لو موجودة)
    try {
      sqlite.exec(`DELETE FROM sqlite_sequence;`);
    } catch {
      // sqlite_sequence لا تُنشأ إلا لو كان في الجدول عمود INTEGER PRIMARY KEY AUTOINCREMENT
      // — تجاهل الخطأ لو لم تُنشأ بعد.
    }
    sqlite.pragma("foreign_keys = ON");
    console.log("[seed] ✓ تم التفريغ.");
  }

  // --------------------------------------------------------
  // 1. المحل (store)
  // --------------------------------------------------------
  const storeUuid = uuid();
  const store = db
    .insert(schema.stores)
    .values({
      uuid: storeUuid,
      name: "محل الإلكترونيات الجزائر — فرع وسط البلاد",
      ccp: "0012345678",
      ccpKey: "74",
      address: "12 شارع ديدوش مراد، وسط البلاد، الجزائر العاصمة",
      phone: "021123456",
    })
    .returning()
    .get();

  console.log(`[seed] ✓ store #${store.id} — ${store.name}`);

  const storeId = store.id;

  // --------------------------------------------------------
  // 2. الجهاز (device)
  // --------------------------------------------------------
  const deviceUuid = uuid();
  const device = db
    .insert(schema.devices)
    .values({
      uuid: deviceUuid,
      storeId,
      name: "الجهاز الرئيسي — صندوق المحاسبة",
      machineIdHash: "pending-activation",
      isActive: true,
      lastSeenAt: nowIso(),
    })
    .returning()
    .get();

  console.log(`[seed] ✓ device #${device.id} — ${device.name}`);

  const deviceId = device.id;

  // جلسة وهمية لـ logChange (نفس النمط في auth.service.setupInitial)
  const session: SessionLike = {
    storeId,
    deviceId,
    role: "owner",
    permissions: [],
    token: "",
    userId: 0,
    lastActivityAt: Date.now(),
  };

  // closure محلي يستعمل db المعرفة داخل main()
  const logChange = (args: {
    uuid: string;
    tableName: string;
    operation: "insert" | "update" | "delete";
    data: unknown;
    session: SessionLike;
  }): void => {
    db.insert(schema.changeLog)
      .values({
        uuid: args.uuid,
        tableName: args.tableName,
        operation: args.operation,
        data: args.data ? JSON.stringify(args.data) : null,
        storeId: args.session.storeId,
        deviceId: args.session.deviceId ?? null,
        syncedAt: null,
      })
      .run();
  };

  logChange({
    uuid: storeUuid,
    tableName: "stores",
    operation: "insert",
    data: store,
    session,
  });

  // --------------------------------------------------------
  // 3. المستخدمون (users)
  // --------------------------------------------------------
  const userIds: number[] = [];

  for (const spec of userSpecs) {
    const passwordHash = bcrypt.hashSync(spec.password, SALT_ROUNDS);
    const userUuid = uuid();
    const user = db
      .insert(schema.users)
      .values({
        uuid: userUuid,
        storeId,
        username: spec.username,
        passwordHash,
        fullName: spec.fullName,
        role: spec.role,
        permissions: JSON.stringify(spec.permissions),
        isActive: true,
        deviceId,
      })
      .returning()
      .get();

    userIds.push(user.id);

    logChange({
      uuid: userUuid,
      tableName: "users",
      operation: "insert",
      data: { ...user, passwordHash: "[REDACTED]" },
      session,
    });

    console.log(
      `[seed] ✓ user #${user.id} — ${user.username} (${user.role}) — ${user.fullName}`
    );
  }

  const ownerId = userIds[0];
  const cashier1Id = userIds[1];
  const cashier2Id = userIds[2];

  // تحديث الجلسة لتعكس userId الفعلي
  session.userId = ownerId;

  // --------------------------------------------------------
  // 4. الإعدادات (app_settings)
  // --------------------------------------------------------
  const defaultSettings: Record<string, string> = {
    language: "ar",
    theme: "light",
    backup_dir: "", // فارغ = الافتراضي userData/backups
    store_name: store.name,
    store_ccp: store.ccp,
    store_ccp_key: store.ccpKey,
  };

  for (const [key, value] of Object.entries(defaultSettings)) {
    db.insert(schema.appSettings)
      .values({ key, value })
      .onConflictDoUpdate({
        target: schema.appSettings.key,
        set: { value, updatedAt: nowIso() },
      })
      .run();
  }

  console.log(
    `[seed] ✓ app_settings (${Object.keys(defaultSettings).length} keys)`
  );

  // --------------------------------------------------------
  // 5. الزبائن (customers) — 30 زبونًا
  // --------------------------------------------------------
  const customers: schema.Customer[] = [];

  for (let i = 0; i < 30; i++) {
    const firstName = firstNames[i % firstNames.length];
    const lastName = lastNames[i % lastNames.length];
    const { ccp, ccpKey } = randomCcp();

    // تجنّب تكرار CCP — تحقق سريع من قائمة المُنشأة.
    let attempts = 0;
    let finalCcp = ccp;
    let finalCcpKey = ccpKey;
    while (customers.some((c) => c.ccp === finalCcp) && attempts < 10) {
      const regen = randomCcp();
      finalCcp = regen.ccp;
      finalCcpKey = regen.ccpKey;
      attempts++;
    }

    const customerUuid = uuid();
    const created = db
      .insert(schema.customers)
      .values({
        uuid: customerUuid,
        storeId,
        firstName,
        lastName,
        ccp: finalCcp,
        ccpKey: finalCcpKey,
        ccpNormalized: normalizeCcp(finalCcp),
        phone: randomPhone(),
        address: `${randomInt(1, 120)} شارع ${pick([
          "حسن بادي",
          "ديديوش مراد",
          "الأمير عبد القادر",
          "بوزيد سليمان",
          "عبد الرحمن قردان",
        ])}, ${pick(wilayas)}`,
        notes: i % 5 === 0 ? "زبون دائم — أقساط منتظمة" : null,
        isActive: true,
        deviceId,
      })
      .returning()
      .get();

    customers.push(created);

    logChange({
      uuid: customerUuid,
      tableName: "customers",
      operation: "insert",
      data: created,
      session,
    });
  }

  console.log(`[seed] ✓ customers × ${customers.length}`);

  // --------------------------------------------------------
  // 6. المنتجات (products) — 15 منتجًا
  // --------------------------------------------------------
  const products: schema.Product[] = [];

  for (const spec of productSpecs) {
    const productUuid = uuid();
    const serial = `SN-${randomInt(100000, 999999)}-${pick(["A", "B", "C"])}`;
    const created = db
      .insert(schema.products)
      .values({
        uuid: productUuid,
        storeId,
        name: spec.name,
        description: spec.description,
        costPrice: spec.costPrice,
        suggestedPrice: spec.suggestedPrice,
        category: spec.category,
        serialNumber: serial,
        isActive: true,
        deviceId,
      })
      .returning()
      .get();

    products.push(created);

    logChange({
      uuid: productUuid,
      tableName: "products",
      operation: "insert",
      data: created,
      session,
    });
  }

  console.log(`[seed] ✓ products × ${products.length}`);

  // --------------------------------------------------------
  // 7. تسلسلات المراجع (reference_sequences) — لكل سنة
  // --------------------------------------------------------
  const years = [SEED_YEAR - 1, SEED_YEAR]; // مثلاً 2025 و 2026
  for (const year of years) {
    db.insert(schema.referenceSequences)
      .values({
        storeId,
        year,
        nextSequence: 1,
      })
      .onConflictDoNothing()
      .run();
  }

  // --------------------------------------------------------
  // 8. العقود والبنود والأقساط — القلب
  // --------------------------------------------------------
  let totalContracts = 0;
  let totalContractItems = 0;
  let totalInstallments = 0;

  // نعمل داخل transaction واحدة كبيرة لأن الـ service الأصلي يعمل كذلك
  // (db.transaction) — يضمن إما كل شيء أو لا شيء.
  const insertContractWithItems = sqlite.transaction(
    (
      customer: schema.Customer,
      contractYear: number,
      contractStatus: "active" | "completed" | "cancelled",
      itemsSpec: {
        product: schema.Product;
        nbrEcheance: number;
        jourPrel: 10 | 30;
        ddebut: string;
        sellingPrice: number;
        amount: number;
      }[]
    ) => {
      // 1. قراءة/إنشاء reference_sequence للسنة
      let refSeq = db
        .select()
        .from(schema.referenceSequences)
        .where(
          and(
            eq(schema.referenceSequences.storeId, storeId),
            eq(schema.referenceSequences.year, contractYear)
          )
        )
        .all()[0];

      if (!refSeq) {
        refSeq = db
          .insert(schema.referenceSequences)
          .values({
            storeId,
            year: contractYear,
            nextSequence: 1,
          })
          .returning()
          .get();
      }

      const sequence = refSeq.nextSequence;
      db.update(schema.referenceSequences)
        .set({ nextSequence: sequence + 1, updatedAt: nowIso() })
        .where(eq(schema.referenceSequences.id, refSeq.id))
        .run();

      // 2. إنشاء العقد
      const contractUuid = uuid();
      const contract = db
        .insert(schema.contracts)
        .values({
          uuid: contractUuid,
          storeId,
          customerId: customer.id,
          year: contractYear,
          sequence,
          status: contractStatus,
          notes: null,
          deviceId,
        })
        .returning()
        .get();

      logChange({
        uuid: contractUuid,
        tableName: "contracts",
        operation: "insert",
        data: contract,
        session,
      });

      totalContracts++;

      // 3. لكل بند: إنشاء البند + توليد أقساطه
      for (let idx = 0; idx < itemsSpec.length; idx++) {
        const spec = itemsSpec[idx];
        const suffix = idx + 1;
        const yy = String(contractYear).slice(-2);
        const seqStr = String(sequence).padStart(4, "0");
        const reference = `FP${yy}${seqStr}${suffix}`;

        const ddebutDate = parse(spec.ddebut, "yyyy-MM-dd", new Date());
        const dfin = computeDFin(
          ddebutDate,
          spec.nbrEcheance,
          spec.jourPrel
        );
        const dueDates = generateDueDates(
          ddebutDate,
          spec.nbrEcheance,
          spec.jourPrel
        );

        const itemUuid = uuid();
        const itemStatus =
          contractStatus === "cancelled"
            ? "cancelled"
            : spec.nbrEcheance <= 6
              ? "completed"
              : "active";

        const item = db
          .insert(schema.contractItems)
          .values({
            uuid: itemUuid,
            storeId,
            contractId: contract.id,
            productId: spec.product.id,
            productNameSnapshot: spec.product.name,
            productCostPriceSnapshot: spec.product.costPrice ?? null,
            sellingPrice: spec.sellingPrice,
            amount: spec.amount,
            nbrEcheance: spec.nbrEcheance,
            jourPrel: spec.jourPrel,
            ddebut: toIso(ddebutDate),
            dfin,
            reference,
            suffix,
            status: itemStatus,
            deviceId,
          })
          .returning()
          .get();

        logChange({
          uuid: itemUuid,
          tableName: "contract_items",
          operation: "insert",
          data: item,
          session,
        });

        totalContractItems++;

        // توليد الأقساط (N قسط)
        const customerNameSnapshot = `${customer.lastName} ${customer.firstName}`;
        const customerCcpSnapshot = customer.ccp;
        const customerCcpKeySnapshot = customer.ccpKey;

        for (let i = 0; i < dueDates.length; i++) {
          const dueDate = dueDates[i];
          const { month, year: dueYear } = getMonthYear(dueDate);

          let installmentStatus: schema.Installment["status"];
          if (itemStatus === "cancelled") {
            installmentStatus = "pending"; // ملغاة — تُترك pending
          } else if (dueDate.getTime() < SEED_TODAY.getTime()) {
            // قسط سابق — 80% deducted, 10% rejected, 5% opposition, 5% account_closed
            const roll = Math.random();
            if (roll < 0.8) installmentStatus = "deducted";
            else if (roll < 0.9) installmentStatus = "rejected";
            else if (roll < 0.95) installmentStatus = "opposition";
            else installmentStatus = "account_closed";
          } else {
            installmentStatus = "pending";
          }

          const instUuid = uuid();
          const inst = db
            .insert(schema.installments)
            .values({
              uuid: instUuid,
              storeId,
              contractItemId: item.id,
              contractId: contract.id,
              customerId: customer.id,
              customerCcpSnapshot,
              customerCcpKeySnapshot,
              customerNameSnapshot,
              amount: spec.amount,
              reference,
              jourPrel: spec.jourPrel,
              sortOrder: i + 1,
              dueDate: toIso(dueDate),
              dueMonth: month,
              dueYear: dueYear,
              status: installmentStatus,
              deviceId,
            })
            .returning()
            .get();

          logChange({
            uuid: instUuid,
            tableName: "installments",
            operation: "insert",
            data: inst,
            session,
          });

          totalInstallments++;
        }
      }
    }
  );

  // توليد العقود
  let contractsCreated = 0;
  for (const customer of customers) {
    // ~85% من الزبائن لديهم عقد
    if (Math.random() > 0.85) continue;

    // عدد العقود للزبون: 1 (الغالب) أو 2 (زبون دائم)
    const contractsCount = Math.random() < 0.2 ? 2 : 1;

    for (let c = 0; c < contractsCount; c++) {
      // السنة: وزّع بين السنة الماضية والحالية
      const contractYear =
        Math.random() < 0.4 ? SEED_YEAR - 1 : SEED_YEAR;

      const contractStatus = pick(statuses);

      // عدد البنود: 1-3
      const itemsCount = randomInt(1, 3);

      // اختر منتجات عشوائية فريدة لهذا العقد
      const itemsSpec: {
        product: schema.Product;
        nbrEcheance: number;
        jourPrel: 10 | 30;
        ddebut: string;
        sellingPrice: number;
        amount: number;
      }[] = [];

      const usedProductIdx = new Set<number>();
      for (let i = 0; i < itemsCount; i++) {
        let pIdx = randomInt(0, products.length - 1);
        let tries = 0;
        while (usedProductIdx.has(pIdx) && tries < 5) {
          pIdx = randomInt(0, products.length - 1);
          tries++;
        }
        usedProductIdx.add(pIdx);
        const product = products[pIdx];

        const nbrEcheance = pick([6, 10, 12, 15, 18, 24]);
        const jourPrel: 10 | 30 = Math.random() < 0.5 ? 10 : 30;

        // ddebut: في شهر/سنة العقد الفعلية، موزّع على مدار السنة.
        let ddebut: string;
        if (contractYear === SEED_YEAR) {
          const monthsIntoYear = Math.max(
            0,
            SEED_TODAY.getMonth() + randomInt(-6, 3)
          );
          const baseDate = new Date(contractYear, monthsIntoYear, 15);
          ddebut = format(baseDate, "yyyy-MM-dd");
        } else {
          // السنة الماضية: عشوائي على مدار السنة
          const baseDate = new Date(contractYear, randomInt(0, 11), 15);
          ddebut = format(baseDate, "yyyy-MM-dd");
        }

        // سعر البيع = suggestedPrice ± 5% (مرونة تفاوض)
        const sellingPrice = Math.round(
          (product.suggestedPrice ?? 50000) *
            (1 + (Math.random() * 0.1 - 0.05))
        );
        // مبلغ القسط = sellingPrice / nbrEcheance (مقرّب لأعلى)
        const amount = Math.round(sellingPrice / nbrEcheance);

        itemsSpec.push({
          product,
          nbrEcheance,
          jourPrel,
          ddebut,
          sellingPrice,
          amount,
        });
      }

      insertContractWithItems(customer, contractYear, contractStatus, itemsSpec);
      contractsCreated++;
    }
  }

  console.log(
    `[seed] ✓ contracts × ${contractsCreated} | contract_items × ${totalContractItems} | installments × ${totalInstallments}`
  );

  // --------------------------------------------------------
  // 9. الدفعات النقدية (payments) — على بعض الأقساط الملغاة/المرفوضة
  // --------------------------------------------------------
  const installmentsForCash = sqlite
    .prepare(
      `SELECT id, contract_item_id, customer_id, amount FROM installments
       WHERE store_id = ? AND status IN ('rejected', 'opposition', 'account_closed')
       ORDER BY RANDOM() LIMIT 40`
    )
    .all(storeId) as {
      id: number;
      contract_item_id: number;
      customer_id: number;
      amount: number;
    }[];

  let paymentsCount = 0;
  for (const inst of installmentsForCash) {
    const paymentUuid = uuid();
    const receiptNumber = `REC-${SEED_YEAR}-${storeId}-${String(
      randomInt(1, 9999)
    ).padStart(4, "0")}`;

    const payment = db
      .insert(schema.payments)
      .values({
        uuid: paymentUuid,
        storeId,
        customerId: inst.customer_id,
        contractItemId: inst.contract_item_id,
        installmentId: inst.id,
        amount: inst.amount,
        paymentMethod: pick(["cash", "check", "transfer"]),
        paymentDate: toIso(addMonths(SEED_TODAY, -randomInt(0, 6))),
        receiptNumber,
        notes: "دفعة بديلة بعد رفض الاقتطاع",
        createdBy: pick([ownerId, cashier1Id, cashier2Id]),
        deviceId,
      })
      .returning()
      .get();

    logChange({
      uuid: paymentUuid,
      tableName: "payments",
      operation: "insert",
      data: payment,
      session,
    });

    paymentsCount++;
  }

  console.log(`[seed] ✓ payments × ${paymentsCount}`);

  // --------------------------------------------------------
  // 10. ترخيص تجريبي (license_table) — ACTIVE لـ 365 يومًا
  // --------------------------------------------------------
  // ⚠️ هذا ترخيص تجريبي للديمو فقط — لا يحمل توقيعًا حقيقيًا.
  // checkLicenseStatus في licensing.controller.ts لا يتحقق من التوقيع
  // بعد التثبيت المحلي — يكتفي بـ expiresAt و lastSeenAt.
  // في الإنتاج: التفعيل يمر عبر السيرفر + Ed25519.
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

  // امسح أي ترخيص سابق ثم ثبّت الجديد
  sqlite.prepare(`DELETE FROM license_table`).run();
  db.insert(schema.licenseTable)
    .values({
      licenseKey: "DEMO-0000-0000-0000-0000-0000-0000-0000",
      clientId: "demo-client-id",
      clientName: "محل تجريبي — DEMO",
      activatedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      lastSeenAt: now.toISOString(),
    })
    .run();

  console.log(
    `[seed] ✓ license — ACTIVE حتى ${format(expiresAt, "dd/MM/yyyy")}`
  );

  // --------------------------------------------------------
  // 11. سجل التدقيق (audit_log) — إدخالات تجريبية
  // --------------------------------------------------------
  const auditActions = [
    { action: "license.activate", entityType: "license" },
    { action: "user.login", entityType: "user" },
    { action: "user.login", entityType: "user" },
    { action: "contract.create", entityType: "contract" },
    { action: "contract.create", entityType: "contract" },
    { action: "customer.create", entityType: "customer" },
    { action: "debits.exportBalayage", entityType: "debits" },
  ];

  for (const a of auditActions) {
    db.insert(schema.auditLog)
      .values({
        storeId,
        userId: pick([ownerId, cashier1Id, cashier2Id]),
        action: a.action,
        entityType: a.entityType,
        entityId: null,
        details: JSON.stringify({ seed: true, when: nowIso() }),
      })
      .run();
  }

  console.log(`[seed] ✓ audit_log × ${auditActions.length}`);

  // --------------------------------------------------------
  // الملخص النهائي
  // --------------------------------------------------------
  const summary = sqlite
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM stores) AS stores,
        (SELECT COUNT(*) FROM users) AS users,
        (SELECT COUNT(*) FROM devices) AS devices,
        (SELECT COUNT(*) FROM customers) AS customers,
        (SELECT COUNT(*) FROM products) AS products,
        (SELECT COUNT(*) FROM contracts) AS contracts,
        (SELECT COUNT(*) FROM contract_items) AS contract_items,
        (SELECT COUNT(*) FROM installments) AS installments,
        (SELECT COUNT(*) FROM payments) AS payments,
        (SELECT COUNT(*) FROM change_log) AS change_log,
        (SELECT COUNT(*) FROM audit_log) AS audit_log,
        (SELECT COUNT(*) FROM app_settings) AS app_settings,
        (SELECT COUNT(*) FROM license_table) AS license
      `
    )
    .get() as Record<string, number>;

  console.log("\n[seed] === الملخص النهائي ===");
  for (const [k, v] of Object.entries(summary)) {
    console.log(`  ${k.padEnd(20)} ${v}`);
  }

  console.log("\n[seed] ✓ تم. بيانات الديمو جاهزة.");
  console.log("[seed] === بيانات الدخول ===");
  console.log("  owner   : admin / admin1234");
  console.log("  cashier1: cashier1 / cash1234  (صلاحيات محدودة)");
  console.log("  cashier2: cashier2 / cash5678  (صلاحيات موسّعة)");

  sqlite.close();
}

// ============================================================
// تشغيل main — معالجة الأخطاء
// ============================================================

main().catch((err: unknown) => {
  console.error("[seed] ✗ خطأ أثناء التنفيذ:");
  console.error(err);
  process.exit(1);
});