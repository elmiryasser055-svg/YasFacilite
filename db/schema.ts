import {
  sqliteTable,
  text,
  integer,
  real,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";
import { relations, sql } from "drizzle-orm";

// ============================================================
// النظام — System Tables
// ============================================================

// --- stores: المحلات ---
// في v1.0: صف واحد (المحل الحالي). في v1.1: عدة محلات للمزامنة.
export const stores = sqliteTable(
  "stores",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    uuid: text("uuid").notNull(),
    name: text("name").notNull(),
    ccp: text("ccp").notNull(), // 10 digits with leading zeros
    ccpKey: text("ccp_key").notNull(), // e.g., "74"
    address: text("address"),
    phone: text("phone"),
    // أعمدة المزامنة
    createdAt: text("created_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    deletedAt: text("deleted_at"),
    version: integer("version").notNull().default(1),
  },
  (t) => ({
    uuidIdx: uniqueIndex("stores_uuid_idx").on(t.uuid),
  }),
);

// --- users: مستخدمو النظام (owner / cashier) ---
export const users = sqliteTable(
  "users",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    uuid: text("uuid").notNull(),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    username: text("username").notNull(),
    passwordHash: text("password_hash").notNull(), // bcrypt
    fullName: text("full_name").notNull(),
    role: text("role", { enum: ["owner", "cashier"] }).notNull(),
    permissions: text("permissions"), // JSON array of permission strings
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    // أعمدة المزامنة
    createdAt: text("created_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    deletedAt: text("deleted_at"),
    version: integer("version").notNull().default(1),
    deviceId: integer("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
  },
  (t) => ({
    // اسم المستخدم فريد لكل محل
    storeUsernameIdx: uniqueIndex("users_store_username_idx").on(
      t.storeId,
      t.username,
    ),
    uuidIdx: uniqueIndex("users_uuid_idx").on(t.uuid),
    storeIdx: index("users_store_idx").on(t.storeId),
  }),
);

// --- devices: الأجهزة المسجّلة لكل محل ---
// في v1.0: جهاز واحد. في v1.1: عدة أجهزة للمزامنة.
export const devices = sqliteTable(
  "devices",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    uuid: text("uuid").notNull(),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    machineIdHash: text("machine_id_hash").notNull(), // SHA-256 of node-machine-id
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    lastSeenAt: text("last_seen_at"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => ({
    uuidIdx: uniqueIndex("devices_uuid_idx").on(t.uuid),
    storeIdx: index("devices_store_idx").on(t.storeId),
    machineIdx: index("devices_machine_id_hash_idx").on(t.machineIdHash),
  }),
);

// --- app_settings: إعدادات key/value ---
export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
});

// --- audit_log: سجل التدقيق (يراه المالك فقط) ---
export const auditLog = sqliteTable(
  "audit_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    userId: integer("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(), // e.g., "contract.create", "user.delete"
    entityType: text("entity_type").notNull(), // e.g., "contract", "user"
    entityId: integer("entity_id"),
    details: text("details"), // JSON
    createdAt: text("created_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => ({
    storeIdx: index("audit_log_store_idx").on(t.storeId),
    storeCreatedIdx: index("audit_log_store_created_idx").on(
      t.storeId,
      t.createdAt,
    ),
  }),
);

// --- license_table: الترخيص الحالي (singleton — صف واحد كحد أقصى) ---
// يُملأ عند التفعيل، يُتحقق منه offline في كل إقلاع.
export const licenseTable = sqliteTable("license_table", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  licenseKey: text("license_key").notNull(),
  clientId: text("client_id").notNull(),
  clientName: text("client_name").notNull(),
  activatedAt: text("activated_at").notNull(),
  expiresAt: text("expires_at").notNull(),
  lastSeenAt: text("last_seen_at").notNull(),
});

// ============================================================
// الأعمال — Business Tables
// ============================================================

// --- customers: الزبائن ---
export const customers = sqliteTable(
  "customers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    uuid: text("uuid").notNull(),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    ccp: text("ccp").notNull(), // 10 digits with leading zeros, as entered
    ccpKey: text("ccp_key").notNull(), // e.g., "14"
    ccpNormalized: text("ccp_normalized").notNull(), // without leading zeros, for search
    phone: text("phone"),
    address: text("address"),
    notes: text("notes"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    // أعمدة المزامنة
    createdAt: text("created_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    deletedAt: text("deleted_at"),
    version: integer("version").notNull().default(1),
    deviceId: integer("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
  },
  (t) => ({
    uuidIdx: uniqueIndex("customers_uuid_idx").on(t.uuid),
    // CCP فريد لكل محل (زبون واحد لكل CCP)
    storeCcpIdx: uniqueIndex("customers_store_ccp_idx").on(t.storeId, t.ccp),
    storeNameIdx: index("customers_store_name_idx").on(
      t.storeId,
      t.lastName,
      t.firstName,
    ),
    storePhoneIdx: index("customers_store_phone_idx").on(t.storeId, t.phone),
    storeCcpNormalizedIdx: index("customers_store_ccp_normalized_idx").on(
      t.storeId,
      t.ccpNormalized,
    ),
    storeActiveIdx: index("customers_store_active_idx").on(
      t.storeId,
      t.isActive,
      t.deletedAt,
    ),
  }),
);

// --- products: الأجهزة الكهرومنزلية (الكتالوج) ---
export const products = sqliteTable(
  "products",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    uuid: text("uuid").notNull(),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    costPrice: real("cost_price"), // سعر التكلفة — مخفي عن الـ cashier افتراضيًا
    suggestedPrice: real("suggested_price"), // سعر البيع المقترح (السعر الفعلي في العقد)
    category: text("category"),
    serialNumber: text("serial_number"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    // أعمدة المزامنة
    createdAt: text("created_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    deletedAt: text("deleted_at"),
    version: integer("version").notNull().default(1),
    deviceId: integer("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
  },
  (t) => ({
    uuidIdx: uniqueIndex("products_uuid_idx").on(t.uuid),
    storeNameIdx: index("products_store_name_idx").on(t.storeId, t.name),
    storeActiveIdx: index("products_store_active_idx").on(
      t.storeId,
      t.isActive,
      t.deletedAt,
    ),
  }),
);

// --- categories: فئات الاقتطاع ---
// لكل فئة اسم وحساب CCP خاص يستقبل اقتطاعات بنودها — يسجلها المستخدم
// في التسجيل الأولي أو الإعدادات وتُجلب في الواجهة من قاعدة البيانات.
// البند (contract_item) يرتبط بفئة → وصل DEMANDE DE PRELEVEMENT يُوجَّه
// إلى حساب الفئة (ccpB/cleB) بدل حساب المحل، مع fallback لحساب المحل.
// يوم الاقتطاع (jour_prel) ليس للفئة — يُشتق من تاريخ أول اقتطاع
// للبند (نفس يوم كل شهر، 1-31)، فالفئة الواحدة (بحسابها) تخدم أي يوم.
// التفرد (محل + اسم) يُطبَّق في الخدمة لا هنا (فهرس فريد على عمود
// deleted_at لا يمنع التكرار بين الصفوف المحذوفة ناعمًا في SQLite).
export const categories = sqliteTable(
  "categories",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    uuid: text("uuid").notNull(),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    name: text("name").notNull(), // e.g., "فئة الوكيل" — حر بدون ارتباط بيوم
    ccpAccount: text("ccp_account").notNull(), // 10 digits with leading zeros
    ccpKey: text("ccp_key").notNull(), // e.g., "74"
    notes: text("notes"),
    // فئة موقوفة تختفي من اختيارات البنود الجديدة لكن بنودها القديمة
    // تستمر في الطباعة على حسابها
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    // أعمدة المزامنة
    createdAt: text("created_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    deletedAt: text("deleted_at"),
    version: integer("version").notNull().default(1),
    deviceId: integer("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
  },
  (t) => ({
    uuidIdx: uniqueIndex("categories_uuid_idx").on(t.uuid),
    // تفرد الاسم داخل المحل + البحث في قوائم الاختيار
    storeNameIdx: index("categories_store_name_idx").on(t.storeId, t.name),
    storeActiveIdx: index("categories_store_active_idx").on(
      t.storeId,
      t.isActive,
      t.deletedAt,
    ),
  }),
);

// --- contracts: العقود (طلب اقتطاع لكل زبون لكل سنة) ---
// كل عقد = مجموعة بنود بيع لنفس الزبون في نفس السنة.
// المرجع: FP + YY + NNNN (sequence) + لاحقة لكل بند.
export const contracts = sqliteTable(
  "contracts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    uuid: text("uuid").notNull(),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    // تسلسل المرجع لهذا العقد (الجزء NNNN في FP + YY + NNNN)
    year: integer("year").notNull(), // e.g., 2026
    sequence: integer("sequence").notNull(), // e.g., 90 → FP260090...
    // "stopped" = الاقتطاع متوقف — أُوقف اقتطاع العقد برسالة «توقيف
    // عملية الإقتطاع» (صفحة الطباعة): أقساطه المعلّقة صارت stopped،
    // الدين باقٍ لكنه يخرج من دورة الاقتطاع ولا يظهر «نشطًا».
    status: text("status", {
      enum: ["active", "completed", "cancelled", "stopped"],
    })
      .notNull()
      .default("active"),
    notes: text("notes"),
    // أعمدة المزامنة
    createdAt: text("created_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    deletedAt: text("deleted_at"),
    version: integer("version").notNull().default(1),
    deviceId: integer("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
  },
  (t) => ({
    uuidIdx: uniqueIndex("contracts_uuid_idx").on(t.uuid),
    // تسلسل فريد لكل محل+سنة (لا تكرار في رقم المرجع)
    storeYearSeqIdx: uniqueIndex("contracts_store_year_seq_idx").on(
      t.storeId,
      t.year,
      t.sequence,
    ),
    storeCustomerIdx: index("contracts_store_customer_idx").on(
      t.storeId,
      t.customerId,
    ),
    storeStatusIdx: index("contracts_store_status_idx").on(t.storeId, t.status),
  }),
);

// --- contract_items: بنود العقد (كل بند = جهاز واحد بجدول أقساطه الخاص) ---
// كل بند له مرجعه الخاص: FP + YY + NNNN + suffix
export const contractItems = sqliteTable(
  "contract_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    uuid: text("uuid").notNull(),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    contractId: integer("contract_id")
      .notNull()
      .references(() => contracts.id, { onDelete: "cascade" }),
    productId: integer("product_id").references(() => products.id, {
      onDelete: "set null", // المنتج قد يُحذف، لكن البند يحتفظ بـ snapshot
    }),
    // فئة الاقتطاع — تحدد حساب CCP المُوجَّه إليه وصل الاستقطاع.
    // nullable عمدًا: البنود القديمة (قبل الهجرة) تعود null → حساب المحل.
    categoryId: integer("category_id").references(() => categories.id, {
      onDelete: "set null", // الفئة قد تُحذف → البند يرجع لحساب المحل
    }),
    // Snapshots (قيم وقت البيع — لا تتغيّر)
    productNameSnapshot: text("product_name_snapshot").notNull(),
    productCostPriceSnapshot: real("product_cost_price_snapshot"), // للأرباح
    sellingPrice: real("selling_price").notNull(), // إجمالي سعر البيع لهذا البند
    // خطة الأقساط
    amount: real("amount").notNull(), // مبلغ القسط الشهري (MontantVo)
    nbrEcheance: integer("nbr_echeance").notNull(), // عدد الأقساط
    jourPrel: integer("jour_prel").notNull(), // يوم الاقتطاع — مشتق من ddebut (1-31)
    ddebut: text("ddebut").notNull(), // ISO date — أول اقتطاع
    dfin: text("dfin").notNull(), // ISO date — آخر اقتطاع (مشتق)
    // المرجع
    reference: text("reference").notNull(), // FP + YY + NNNN + suffix
    suffix: integer("suffix").notNull(), // اللاحقة (1, 2, 3...)
    // الحالة
    // "stopped" = الاقتطاع متوقف — أُوقف اقتطاع العقد برسالة «توقيف
    // عملية الإقتطاع» (صفحة الطباعة): أقساطه المعلّقة صارت stopped،
    // الدين باقٍ لكنه يخرج من دورة الاقتطاع ولا يظهر «نشطًا».
    status: text("status", {
      enum: ["active", "completed", "cancelled", "stopped"],
    })
      .notNull()
      .default("active"),
    // أعمدة المزامنة
    createdAt: text("created_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    deletedAt: text("deleted_at"),
    version: integer("version").notNull().default(1),
    deviceId: integer("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
  },
  (t) => ({
    uuidIdx: uniqueIndex("contract_items_uuid_idx").on(t.uuid),
    // المرجع فريد لكل محل (لا تكرار)
    storeReferenceIdx: uniqueIndex("contract_items_store_reference_idx").on(
      t.storeId,
      t.reference,
    ),
    contractIdx: index("contract_items_contract_idx").on(t.contractId),
    // فحص "الفئة مستعملة؟" + join الطباعة
    categoryIdx: index("contract_items_category_idx").on(t.categoryId),
    // فهارس تصدير ETAT BALAYAGE (فلترة بشهر+سنة ddebut + jour_prel)
    storeDdebutJourIdx: index("contract_items_store_ddebut_jour_idx").on(
      t.storeId,
      t.jourPrel,
      t.ddebut,
    ),
    storeStatusIdx: index("contract_items_store_status_idx").on(
      t.storeId,
      t.status,
    ),
  }),
);

// --- installments: الأقساط الشهرية (سجل حالة كل قسط) ---
// كل contract_item يولّد nbrEcheance قسطًا. كل قسط = شهر واحد.
// هذا الجدول هو مصدر RETOUR matching وشاشة اقتطاعات الشهر.
export const installments = sqliteTable(
  "installments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    uuid: text("uuid").notNull(),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    contractItemId: integer("contract_item_id")
      .notNull()
      .references(() => contractItems.id, { onDelete: "cascade" }),
    contractId: integer("contract_id")
      .notNull()
      .references(() => contracts.id, { onDelete: "cascade" }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    // Snapshots (قيم وقت إنشاء العقد — للمطابقة والعرض بدون JOIN)
    customerCcpSnapshot: text("customer_ccp_snapshot").notNull(), // للـ RETOUR matching
    customerCcpKeySnapshot: text("customer_ccp_key_snapshot").notNull(),
    customerNameSnapshot: text("customer_name_snapshot").notNull(), // NOM PRENOM
    amount: real("amount").notNull(), // مبلغ القسط (snapshot من contract_item)
    reference: text("reference").notNull(), // مرجع البند الأب
    jourPrel: integer("jour_prel").notNull(), // يوم الاقتطاع — مشتق من ddebut (1-31)
    sortOrder: integer("sort_order").notNull(), // 1-based (القسط 1 من 12)
    // تاريخ الاستحقاق
    dueDate: text("due_date").notNull(), // ISO date (e.g., "2026-10-30")
    dueMonth: integer("due_month").notNull(), // 1-12 (denormalized for filtering)
    dueYear: integer("due_year").notNull(), // denormalized
    // الحالة
    status: text("status", {
      enum: [
        "pending", // لم يُقتطع بعد
        "deducted", // مقتطع بنجاح
        "rejected", // مرفوض
        "opposition", // معارضة
        "account_closed", // حساب مغلق
        "manual_paid", // دفع نقدي بديل
        "stopped", // متوقفة — أُوقف اقتطاعها برسالة «توقيف عملية الإقتطاع»
        "split",
      ],
    })
      .notNull()
      .default("pending"),
    // بيانات RETOUR (تُملأ عند الاستيراد)
    posteReference: text("poste_reference"), // مرجع بريد الجزائر (للمرجعية فقط)
    processedAt: text("processed_at"), // وقت استيراد RETOUR
    processedDate: text("processed_date"), // التاريخ من RETOUR [51:61]
    // أعمدة المزامنة
    createdAt: text("created_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    deletedAt: text("deleted_at"),
    version: integer("version").notNull().default(1),
    deviceId: integer("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
    splitParentId: integer("split_parent_id"),
    splitIndex: integer("split_index"),
    splitTotal: integer("split_total"),
  },
  (t) => ({
    uuidIdx: uniqueIndex("installments_uuid_idx").on(t.uuid),
    contractItemIdx: index("installments_contract_item_idx").on(
      t.contractItemId,
    ),
    contractIdx: index("installments_contract_idx").on(t.contractId),
    customerIdx: index("installments_customer_idx").on(t.customerId),
    // شاشة اقتطاعات الشهر: فلترة بـ store + due_month + due_year
    // (+ jour_prel اختياريًا — بدون الفلتر = كل أيام الشهر)
    storeJourMonthIdx: index("installments_store_jour_month_idx").on(
      t.storeId,
      t.jourPrel,
      t.dueMonth,
      t.dueYear,
    ),
    // RETOUR matching: CCP + amount + due_month + due_year
    storeCcpAmountMonthIdx: index("installments_store_ccp_amount_month_idx").on(
      t.storeId,
      t.customerCcpSnapshot,
      t.amount,
      t.dueMonth,
      t.dueYear,
    ),
    // فلترة بالحالة
    storeStatusIdx: index("installments_store_status_idx").on(
      t.storeId,
      t.status,
    ),
  }),
);

// --- payments: الدفعات النقدية (غير اقتطاعات CCP) ---
// دفعات يدوية: نقدي، شيك، تحويل. لها إيصالات.
export const payments = sqliteTable(
  "payments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    uuid: text("uuid").notNull(),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    contractItemId: integer("contract_item_id").references(
      () => contractItems.id,
      { onDelete: "set null" },
    ),
    installmentId: integer("installment_id").references(() => installments.id, {
      onDelete: "set null",
    }),
    amount: real("amount").notNull(),
    paymentMethod: text("payment_method", {
      enum: ["cash", "check", "transfer", "other"],
    }).notNull(),
    paymentDate: text("payment_date").notNull(), // ISO date
    receiptNumber: text("receipt_number").notNull(), // auto-generated
    notes: text("notes"),
    createdBy: integer("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    // أعمدة المزامنة
    createdAt: text("created_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    deletedAt: text("deleted_at"),
    version: integer("version").notNull().default(1),
    deviceId: integer("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
  },
  (t) => ({
    uuidIdx: uniqueIndex("payments_uuid_idx").on(t.uuid),
    receiptIdx: uniqueIndex("payments_receipt_idx").on(
      t.storeId,
      t.receiptNumber,
    ),
    customerIdx: index("payments_customer_idx").on(t.storeId, t.customerId),
    dateIdx: index("payments_store_date_idx").on(t.storeId, t.paymentDate),
  }),
);

// ============================================================
// نظام المراجع — Reference System
// ============================================================

// --- reference_sequences: عداد المراجع لكل محل+سنة ---
// في v1.0: صف واحد لكل (store_id, year). next_sequence يزيد مع كل عقد جديد.
// في v1.1: يبقى كـ high-water mark (أعلى تسلسل مُخصص) لتفادي تعارض عند طلب نطاقات جديدة.
export const referenceSequences = sqliteTable(
  "reference_sequences",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    nextSequence: integer("next_sequence").notNull().default(1),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => ({
    // صف واحد لكل (store_id, year)
    storeYearIdx: uniqueIndex("reference_sequences_store_year_idx").on(
      t.storeId,
      t.year,
    ),
  }),
);

// --- reference_allocations: نطاقات أرقام المراجع لكل جهاز ---
// في v1.0: صف واحد (الجهاز الحالي يملك النطاق كله 1..9999).
// في v1.1: كل جهاز يحجز نطاقًا (مثلاً 100 رقم) عند توفر الشبكة لتجنب تعارض المراجع.
// الجدول جاهز من v1.0 لتفادي migration في v1.1 — لكن منطق الحجز يُفعّل في v1.1.
export const referenceAllocations = sqliteTable(
  "reference_allocations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    deviceId: integer("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    rangeStart: integer("range_start").notNull(), // e.g., 1
    rangeEnd: integer("range_end").notNull(), // e.g., 100
    nextSequence: integer("next_sequence").notNull(), // next available in this range
    allocatedAt: text("allocated_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    exhaustedAt: text("exhausted_at"), // null = نشط، يُملأ عند next_sequence > range_end
  },
  (t) => ({
    // النطاق النشط لكل جهاز+سنة
    deviceYearActiveIdx: index("ref_alloc_device_year_active_idx").on(
      t.storeId,
      t.deviceId,
      t.year,
      t.exhaustedAt,
    ),
  }),
);

// ============================================================
// المزامنة — Sync Infrastructure
// ============================================================

// --- change_log: سجل تغييرات المزامنة ---
// في v1.0: يُكتب تلقائيًا بعد كل عملية كتابة على جداول الأعمال، لكن لا يُزامن.
//   بنية تحتية جاهزة لـ v1.1 — يضاف عميل المزامنة فقط.
//   الفائدة في v1.0: audit trail تفصيلي + إمكانية "undo" + ترقية سلسة لـ v1.1.
// في v1.1: عميل المزامنة يقرأ حيث synced_at IS NULL، يرفعها للسيرفر،
//   يجلب تغييرات الأجهزة/المحلات الأخرى، يطبّقها محليًا.
export const changeLog = sqliteTable(
  "change_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // السجل المتأثر
    uuid: text("uuid").notNull(), // UUID of the affected business record
    tableName: text("table_name").notNull(), // e.g., "customers", "contracts"
    operation: text("operation", {
      enum: ["insert", "update", "delete"],
    }).notNull(),
    data: text("data"), // JSON: full record state after the operation (null for delete)
    // تتبّع المنشأ
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    deviceId: integer("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
    // تتبّع المزامنة
    syncedAt: text("synced_at"), // null حتى يُرفع للسيرفر بنجاح
    createdAt: text("created_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => ({
    // استعلام push في v1.1: entries حيث synced_at IS NULL
    storeUnsyncedIdx: index("change_log_store_unsynced_idx").on(
      t.storeId,
      t.syncedAt,
    ),
    // استعلام بـ UUID السجل (إعادة تشغيل التاريخ / استرجاع سجل كامل)
    uuidIdx: index("change_log_uuid_idx").on(t.uuid),
    // تنظيف بالعمر (حذف entries قديمة بعد المزامنة)
    storeCreatedIdx: index("change_log_store_created_idx").on(
      t.storeId,
      t.createdAt,
    ),
  }),
);

// ============================================================
// العلاقات — Relations
// ============================================================

export const storesRelations = relations(stores, ({ many }) => ({
  users: many(users),
  devices: many(devices),
  customers: many(customers),
  products: many(products),
  categories: many(categories),
  contracts: many(contracts),
  payments: many(payments),
  auditLogs: many(auditLog),
  changeLogs: many(changeLog),
  referenceAllocations: many(referenceAllocations),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  store: one(stores, { fields: [users.storeId], references: [stores.id] }),
  payments: many(payments),
  auditLogs: many(auditLog),
}));

export const devicesRelations = relations(devices, ({ one, many }) => ({
  store: one(stores, { fields: [devices.storeId], references: [stores.id] }),
  changeLogs: many(changeLog),
  referenceAllocations: many(referenceAllocations),
}));

export const customersRelations = relations(customers, ({ one, many }) => ({
  store: one(stores, { fields: [customers.storeId], references: [stores.id] }),
  contracts: many(contracts),
  installments: many(installments),
  payments: many(payments),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  store: one(stores, { fields: [products.storeId], references: [stores.id] }),
  contractItems: many(contractItems),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  store: one(stores, { fields: [categories.storeId], references: [stores.id] }),
  contractItems: many(contractItems),
}));

export const contractsRelations = relations(contracts, ({ one, many }) => ({
  store: one(stores, { fields: [contracts.storeId], references: [stores.id] }),
  customer: one(customers, {
    fields: [contracts.customerId],
    references: [customers.id],
  }),
  items: many(contractItems),
  installments: many(installments),
}));

export const contractItemsRelations = relations(
  contractItems,
  ({ one, many }) => ({
    store: one(stores, {
      fields: [contractItems.storeId],
      references: [stores.id],
    }),
    contract: one(contracts, {
      fields: [contractItems.contractId],
      references: [contracts.id],
    }),
    product: one(products, {
      fields: [contractItems.productId],
      references: [products.id],
    }),
    // فئة الاقتطاع — تحدد حساب CCP المُوجَّه إليه الوصل
    category: one(categories, {
      fields: [contractItems.categoryId],
      references: [categories.id],
    }),
    installments: many(installments),
    payments: many(payments),
  }),
);

export const installmentsRelations = relations(installments, ({ one }) => ({
  store: one(stores, {
    fields: [installments.storeId],
    references: [stores.id],
  }),
  contractItem: one(contractItems, {
    fields: [installments.contractItemId],
    references: [contractItems.id],
  }),
  contract: one(contracts, {
    fields: [installments.contractId],
    references: [contracts.id],
  }),
  customer: one(customers, {
    fields: [installments.customerId],
    references: [customers.id],
  }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  store: one(stores, { fields: [payments.storeId], references: [stores.id] }),
  customer: one(customers, {
    fields: [payments.customerId],
    references: [customers.id],
  }),
  contractItem: one(contractItems, {
    fields: [payments.contractItemId],
    references: [contractItems.id],
  }),
  installment: one(installments, {
    fields: [payments.installmentId],
    references: [installments.id],
  }),
  createdByUser: one(users, {
    fields: [payments.createdBy],
    references: [users.id],
  }),
}));

export const auditLogRelations = relations(auditLog, ({ one }) => ({
  store: one(stores, { fields: [auditLog.storeId], references: [stores.id] }),
  user: one(users, { fields: [auditLog.userId], references: [users.id] }),
}));

export const changeLogRelations = relations(changeLog, ({ one }) => ({
  store: one(stores, { fields: [changeLog.storeId], references: [stores.id] }),
  device: one(devices, {
    fields: [changeLog.deviceId],
    references: [devices.id],
  }),
}));

export const referenceAllocationsRelations = relations(
  referenceAllocations,
  ({ one }) => ({
    store: one(stores, {
      fields: [referenceAllocations.storeId],
      references: [stores.id],
    }),
    device: one(devices, {
      fields: [referenceAllocations.deviceId],
      references: [devices.id],
    }),
  }),
);

// ============================================================
// تصدير الأنواع — Type Exports
// ============================================================

export type Store = typeof stores.$inferSelect;
export type NewStore = typeof stores.$inferInsert;

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type Device = typeof devices.$inferSelect;
export type NewDevice = typeof devices.$inferInsert;

export type AppSetting = typeof appSettings.$inferSelect;
export type NewAppSetting = typeof appSettings.$inferInsert;

export type AuditLogEntry = typeof auditLog.$inferSelect;
export type NewAuditLogEntry = typeof auditLog.$inferInsert;

export type LicenseRow = typeof licenseTable.$inferSelect;

export type Customer = typeof customers.$inferSelect;
export type NewCustomer = typeof customers.$inferInsert;

export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;

export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;

export type Contract = typeof contracts.$inferSelect;
export type NewContract = typeof contracts.$inferInsert;

export type ContractItem = typeof contractItems.$inferSelect;
export type NewContractItem = typeof contractItems.$inferInsert;

export type Installment = typeof installments.$inferSelect;
export type NewInstallment = typeof installments.$inferInsert;

export type Payment = typeof payments.$inferSelect;
export type NewPayment = typeof payments.$inferInsert;

export type ReferenceSequence = typeof referenceSequences.$inferSelect;
export type NewReferenceSequence = typeof referenceSequences.$inferInsert;

export type ReferenceAllocation = typeof referenceAllocations.$inferSelect;
export type NewReferenceAllocation = typeof referenceAllocations.$inferInsert;

export type ChangeLogEntry = typeof changeLog.$inferSelect;
export type NewChangeLogEntry = typeof changeLog.$inferInsert;
