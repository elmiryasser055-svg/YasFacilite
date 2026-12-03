"use strict";
// db/schema.ts
// YasFacilite — تعريف Drizzle الكامل لقاعدة بيانات SQLite
// المصدر الوحيد للحقيقة لكل الجداول والعلاقات.
//
// الاصطلاحات (مطابقة لـ STANDARDS-ELECTRON-PROJECT.md قسم 5.4):
// - أسماء الجداول: snake_case جمع (users, customers, contract_items)
// - أسماء الأعمدة: snake_case (created_at, user_id, is_active)
// - الطوابع الزمنية: text مع default sql`(CURRENT_TIMESTAMP)`
// - المفاتيح الأجنبية: references مع onDelete صريح (cascade / set null)
// - العلامات المنطقية: integer mode:'boolean'
// - الفهارس: uniqueIndex للقيود الفريدة، index للأعمدة المتكررة في الاستعلام
//
// v1.0: standalone — لا change_log، لا عميل مزامنة.
// أعمدة المزامنة (uuid, store_id, device_id, updated_at, deleted_at, version)
// مضمّنة في جداول الأعمال لتفادي migration مؤلم في v1.1.
Object.defineProperty(exports, "__esModule", { value: true });
exports.referenceAllocationsRelations = exports.changeLogRelations = exports.auditLogRelations = exports.paymentsRelations = exports.installmentsRelations = exports.contractItemsRelations = exports.contractsRelations = exports.productsRelations = exports.customersRelations = exports.devicesRelations = exports.usersRelations = exports.storesRelations = exports.changeLog = exports.referenceAllocations = exports.referenceSequences = exports.payments = exports.installments = exports.contractItems = exports.contracts = exports.products = exports.customers = exports.licenseTable = exports.auditLog = exports.appSettings = exports.devices = exports.users = exports.stores = void 0;
const sqlite_core_1 = require("drizzle-orm/sqlite-core");
const drizzle_orm_1 = require("drizzle-orm");
// ============================================================
// النظام — System Tables
// ============================================================
// --- stores: المحلات ---
// في v1.0: صف واحد (المحل الحالي). في v1.1: عدة محلات للمزامنة.
exports.stores = (0, sqlite_core_1.sqliteTable)("stores", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    uuid: (0, sqlite_core_1.text)("uuid").notNull(),
    name: (0, sqlite_core_1.text)("name").notNull(),
    ccp: (0, sqlite_core_1.text)("ccp").notNull(), // 10 digits with leading zeros
    ccpKey: (0, sqlite_core_1.text)("ccp_key").notNull(), // e.g., "74"
    address: (0, sqlite_core_1.text)("address"),
    phone: (0, sqlite_core_1.text)("phone"),
    // أعمدة المزامنة
    createdAt: (0, sqlite_core_1.text)("created_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    updatedAt: (0, sqlite_core_1.text)("updated_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    deletedAt: (0, sqlite_core_1.text)("deleted_at"),
    version: (0, sqlite_core_1.integer)("version").notNull().default(1),
}, (t) => ({
    uuidIdx: (0, sqlite_core_1.uniqueIndex)("stores_uuid_idx").on(t.uuid),
}));
// --- users: مستخدمو النظام (owner / cashier) ---
exports.users = (0, sqlite_core_1.sqliteTable)("users", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    uuid: (0, sqlite_core_1.text)("uuid").notNull(),
    storeId: (0, sqlite_core_1.integer)("store_id")
        .notNull()
        .references(() => exports.stores.id, { onDelete: "cascade" }),
    username: (0, sqlite_core_1.text)("username").notNull(),
    passwordHash: (0, sqlite_core_1.text)("password_hash").notNull(), // bcrypt
    fullName: (0, sqlite_core_1.text)("full_name").notNull(),
    role: (0, sqlite_core_1.text)("role", { enum: ["owner", "cashier"] }).notNull(),
    permissions: (0, sqlite_core_1.text)("permissions"), // JSON array of permission strings
    isActive: (0, sqlite_core_1.integer)("is_active", { mode: "boolean" }).notNull().default(true),
    // أعمدة المزامنة
    createdAt: (0, sqlite_core_1.text)("created_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    updatedAt: (0, sqlite_core_1.text)("updated_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    deletedAt: (0, sqlite_core_1.text)("deleted_at"),
    version: (0, sqlite_core_1.integer)("version").notNull().default(1),
    deviceId: (0, sqlite_core_1.integer)("device_id").references(() => exports.devices.id, {
        onDelete: "set null",
    }),
}, (t) => ({
    // اسم المستخدم فريد لكل محل
    storeUsernameIdx: (0, sqlite_core_1.uniqueIndex)("users_store_username_idx").on(t.storeId, t.username),
    uuidIdx: (0, sqlite_core_1.uniqueIndex)("users_uuid_idx").on(t.uuid),
    storeIdx: (0, sqlite_core_1.index)("users_store_idx").on(t.storeId),
}));
// --- devices: الأجهزة المسجّلة لكل محل ---
// في v1.0: جهاز واحد. في v1.1: عدة أجهزة للمزامنة.
exports.devices = (0, sqlite_core_1.sqliteTable)("devices", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    uuid: (0, sqlite_core_1.text)("uuid").notNull(),
    storeId: (0, sqlite_core_1.integer)("store_id")
        .notNull()
        .references(() => exports.stores.id, { onDelete: "cascade" }),
    name: (0, sqlite_core_1.text)("name").notNull(),
    machineIdHash: (0, sqlite_core_1.text)("machine_id_hash").notNull(), // SHA-256 of node-machine-id
    isActive: (0, sqlite_core_1.integer)("is_active", { mode: "boolean" }).notNull().default(true),
    lastSeenAt: (0, sqlite_core_1.text)("last_seen_at"),
    createdAt: (0, sqlite_core_1.text)("created_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
}, (t) => ({
    uuidIdx: (0, sqlite_core_1.uniqueIndex)("devices_uuid_idx").on(t.uuid),
    storeIdx: (0, sqlite_core_1.index)("devices_store_idx").on(t.storeId),
    machineIdx: (0, sqlite_core_1.index)("devices_machine_id_hash_idx").on(t.machineIdHash),
}));
// --- app_settings: إعدادات key/value ---
exports.appSettings = (0, sqlite_core_1.sqliteTable)("app_settings", {
    key: (0, sqlite_core_1.text)("key").primaryKey(),
    value: (0, sqlite_core_1.text)("value").notNull(),
    updatedAt: (0, sqlite_core_1.text)("updated_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
});
// --- audit_log: سجل التدقيق (يراه المالك فقط) ---
exports.auditLog = (0, sqlite_core_1.sqliteTable)("audit_log", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    storeId: (0, sqlite_core_1.integer)("store_id")
        .notNull()
        .references(() => exports.stores.id, { onDelete: "cascade" }),
    userId: (0, sqlite_core_1.integer)("user_id").references(() => exports.users.id, {
        onDelete: "set null",
    }),
    action: (0, sqlite_core_1.text)("action").notNull(), // e.g., "contract.create", "user.delete"
    entityType: (0, sqlite_core_1.text)("entity_type").notNull(), // e.g., "contract", "user"
    entityId: (0, sqlite_core_1.integer)("entity_id"),
    details: (0, sqlite_core_1.text)("details"), // JSON
    createdAt: (0, sqlite_core_1.text)("created_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
}, (t) => ({
    storeIdx: (0, sqlite_core_1.index)("audit_log_store_idx").on(t.storeId),
    storeCreatedIdx: (0, sqlite_core_1.index)("audit_log_store_created_idx").on(t.storeId, t.createdAt),
}));
// --- license_table: الترخيص الحالي (singleton — صف واحد كحد أقصى) ---
// يُملأ عند التفعيل، يُتحقق منه offline في كل إقلاع.
exports.licenseTable = (0, sqlite_core_1.sqliteTable)("license_table", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    licenseKey: (0, sqlite_core_1.text)("license_key").notNull(),
    clientId: (0, sqlite_core_1.text)("client_id").notNull(),
    clientName: (0, sqlite_core_1.text)("client_name").notNull(),
    activatedAt: (0, sqlite_core_1.text)("activated_at").notNull(),
    expiresAt: (0, sqlite_core_1.text)("expires_at").notNull(),
    lastSeenAt: (0, sqlite_core_1.text)("last_seen_at").notNull(),
});
// ============================================================
// الأعمال — Business Tables
// ============================================================
// --- customers: الزبائن ---
exports.customers = (0, sqlite_core_1.sqliteTable)("customers", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    uuid: (0, sqlite_core_1.text)("uuid").notNull(),
    storeId: (0, sqlite_core_1.integer)("store_id")
        .notNull()
        .references(() => exports.stores.id, { onDelete: "cascade" }),
    firstName: (0, sqlite_core_1.text)("first_name").notNull(),
    lastName: (0, sqlite_core_1.text)("last_name").notNull(),
    ccp: (0, sqlite_core_1.text)("ccp").notNull(), // 10 digits with leading zeros, as entered
    ccpKey: (0, sqlite_core_1.text)("ccp_key").notNull(), // e.g., "14"
    ccpNormalized: (0, sqlite_core_1.text)("ccp_normalized").notNull(), // without leading zeros, for search
    phone: (0, sqlite_core_1.text)("phone"),
    address: (0, sqlite_core_1.text)("address"),
    notes: (0, sqlite_core_1.text)("notes"),
    isActive: (0, sqlite_core_1.integer)("is_active", { mode: "boolean" }).notNull().default(true),
    // أعمدة المزامنة
    createdAt: (0, sqlite_core_1.text)("created_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    updatedAt: (0, sqlite_core_1.text)("updated_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    deletedAt: (0, sqlite_core_1.text)("deleted_at"),
    version: (0, sqlite_core_1.integer)("version").notNull().default(1),
    deviceId: (0, sqlite_core_1.integer)("device_id").references(() => exports.devices.id, {
        onDelete: "set null",
    }),
}, (t) => ({
    uuidIdx: (0, sqlite_core_1.uniqueIndex)("customers_uuid_idx").on(t.uuid),
    // CCP فريد لكل محل (زبون واحد لكل CCP)
    storeCcpIdx: (0, sqlite_core_1.uniqueIndex)("customers_store_ccp_idx").on(t.storeId, t.ccp),
    storeNameIdx: (0, sqlite_core_1.index)("customers_store_name_idx").on(t.storeId, t.lastName, t.firstName),
    storePhoneIdx: (0, sqlite_core_1.index)("customers_store_phone_idx").on(t.storeId, t.phone),
    storeCcpNormalizedIdx: (0, sqlite_core_1.index)("customers_store_ccp_normalized_idx").on(t.storeId, t.ccpNormalized),
    storeActiveIdx: (0, sqlite_core_1.index)("customers_store_active_idx").on(t.storeId, t.isActive, t.deletedAt),
}));
// --- products: الأجهزة الكهرومنزلية (الكتالوج) ---
exports.products = (0, sqlite_core_1.sqliteTable)("products", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    uuid: (0, sqlite_core_1.text)("uuid").notNull(),
    storeId: (0, sqlite_core_1.integer)("store_id")
        .notNull()
        .references(() => exports.stores.id, { onDelete: "cascade" }),
    name: (0, sqlite_core_1.text)("name").notNull(),
    description: (0, sqlite_core_1.text)("description"),
    costPrice: (0, sqlite_core_1.real)("cost_price"), // سعر التكلفة — مخفي عن الـ cashier افتراضيًا
    suggestedPrice: (0, sqlite_core_1.real)("suggested_price"), // سعر البيع المقترح (السعر الفعلي في العقد)
    category: (0, sqlite_core_1.text)("category"),
    serialNumber: (0, sqlite_core_1.text)("serial_number"),
    isActive: (0, sqlite_core_1.integer)("is_active", { mode: "boolean" }).notNull().default(true),
    // أعمدة المزامنة
    createdAt: (0, sqlite_core_1.text)("created_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    updatedAt: (0, sqlite_core_1.text)("updated_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    deletedAt: (0, sqlite_core_1.text)("deleted_at"),
    version: (0, sqlite_core_1.integer)("version").notNull().default(1),
    deviceId: (0, sqlite_core_1.integer)("device_id").references(() => exports.devices.id, {
        onDelete: "set null",
    }),
}, (t) => ({
    uuidIdx: (0, sqlite_core_1.uniqueIndex)("products_uuid_idx").on(t.uuid),
    storeNameIdx: (0, sqlite_core_1.index)("products_store_name_idx").on(t.storeId, t.name),
    storeActiveIdx: (0, sqlite_core_1.index)("products_store_active_idx").on(t.storeId, t.isActive, t.deletedAt),
}));
// --- contracts: العقود (طلب اقتطاع لكل زبون لكل سنة) ---
// كل عقد = مجموعة بنود بيع لنفس الزبون في نفس السنة.
// المرجع: FP + YY + NNNN (sequence) + لاحقة لكل بند.
exports.contracts = (0, sqlite_core_1.sqliteTable)("contracts", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    uuid: (0, sqlite_core_1.text)("uuid").notNull(),
    storeId: (0, sqlite_core_1.integer)("store_id")
        .notNull()
        .references(() => exports.stores.id, { onDelete: "cascade" }),
    customerId: (0, sqlite_core_1.integer)("customer_id")
        .notNull()
        .references(() => exports.customers.id, { onDelete: "cascade" }),
    // تسلسل المرجع لهذا العقد (الجزء NNNN في FP + YY + NNNN)
    year: (0, sqlite_core_1.integer)("year").notNull(), // e.g., 2026
    sequence: (0, sqlite_core_1.integer)("sequence").notNull(), // e.g., 90 → FP260090...
    status: (0, sqlite_core_1.text)("status", {
        enum: ["active", "completed", "cancelled"],
    })
        .notNull()
        .default("active"),
    notes: (0, sqlite_core_1.text)("notes"),
    // أعمدة المزامنة
    createdAt: (0, sqlite_core_1.text)("created_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    updatedAt: (0, sqlite_core_1.text)("updated_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    deletedAt: (0, sqlite_core_1.text)("deleted_at"),
    version: (0, sqlite_core_1.integer)("version").notNull().default(1),
    deviceId: (0, sqlite_core_1.integer)("device_id").references(() => exports.devices.id, {
        onDelete: "set null",
    }),
}, (t) => ({
    uuidIdx: (0, sqlite_core_1.uniqueIndex)("contracts_uuid_idx").on(t.uuid),
    // تسلسل فريد لكل محل+سنة (لا تكرار في رقم المرجع)
    storeYearSeqIdx: (0, sqlite_core_1.uniqueIndex)("contracts_store_year_seq_idx").on(t.storeId, t.year, t.sequence),
    storeCustomerIdx: (0, sqlite_core_1.index)("contracts_store_customer_idx").on(t.storeId, t.customerId),
    storeStatusIdx: (0, sqlite_core_1.index)("contracts_store_status_idx").on(t.storeId, t.status),
}));
// --- contract_items: بنود العقد (كل بند = جهاز واحد بجدول أقساطه الخاص) ---
// كل بند له مرجعه الخاص: FP + YY + NNNN + suffix
exports.contractItems = (0, sqlite_core_1.sqliteTable)("contract_items", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    uuid: (0, sqlite_core_1.text)("uuid").notNull(),
    storeId: (0, sqlite_core_1.integer)("store_id")
        .notNull()
        .references(() => exports.stores.id, { onDelete: "cascade" }),
    contractId: (0, sqlite_core_1.integer)("contract_id")
        .notNull()
        .references(() => exports.contracts.id, { onDelete: "cascade" }),
    productId: (0, sqlite_core_1.integer)("product_id").references(() => exports.products.id, {
        onDelete: "set null", // المنتج قد يُحذف، لكن البند يحتفظ بـ snapshot
    }),
    // Snapshots (قيم وقت البيع — لا تتغيّر)
    productNameSnapshot: (0, sqlite_core_1.text)("product_name_snapshot").notNull(),
    productCostPriceSnapshot: (0, sqlite_core_1.real)("product_cost_price_snapshot"), // للأرباح
    sellingPrice: (0, sqlite_core_1.real)("selling_price").notNull(), // إجمالي سعر البيع لهذا البند
    // خطة الأقساط
    amount: (0, sqlite_core_1.real)("amount").notNull(), // مبلغ القسط الشهري (MontantVo)
    nbrEcheance: (0, sqlite_core_1.integer)("nbr_echeance").notNull(), // عدد الأقساط
    jourPrel: (0, sqlite_core_1.integer)("jour_prel").notNull(), // يوم الاقتطاع
    ddebut: (0, sqlite_core_1.text)("ddebut").notNull(), // ISO date — أول اقتطاع
    dfin: (0, sqlite_core_1.text)("dfin").notNull(), // ISO date — آخر اقتطاع (مشتق)
    // المرجع
    reference: (0, sqlite_core_1.text)("reference").notNull(), // FP + YY + NNNN + suffix
    suffix: (0, sqlite_core_1.integer)("suffix").notNull(), // اللاحقة (1, 2, 3...)
    // الحالة
    status: (0, sqlite_core_1.text)("status", {
        enum: ["active", "completed", "cancelled"],
    })
        .notNull()
        .default("active"),
    // أعمدة المزامنة
    createdAt: (0, sqlite_core_1.text)("created_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    updatedAt: (0, sqlite_core_1.text)("updated_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    deletedAt: (0, sqlite_core_1.text)("deleted_at"),
    version: (0, sqlite_core_1.integer)("version").notNull().default(1),
    deviceId: (0, sqlite_core_1.integer)("device_id").references(() => exports.devices.id, {
        onDelete: "set null",
    }),
}, (t) => ({
    uuidIdx: (0, sqlite_core_1.uniqueIndex)("contract_items_uuid_idx").on(t.uuid),
    // المرجع فريد لكل محل (لا تكرار)
    storeReferenceIdx: (0, sqlite_core_1.uniqueIndex)("contract_items_store_reference_idx").on(t.storeId, t.reference),
    contractIdx: (0, sqlite_core_1.index)("contract_items_contract_idx").on(t.contractId),
    // فهارس تصدير ETAT BALAYAGE (فلترة بشهر+سنة ddebut + jour_prel)
    storeDdebutJourIdx: (0, sqlite_core_1.index)("contract_items_store_ddebut_jour_idx").on(t.storeId, t.jourPrel, t.ddebut),
    storeStatusIdx: (0, sqlite_core_1.index)("contract_items_store_status_idx").on(t.storeId, t.status),
}));
// --- installments: الأقساط الشهرية (سجل حالة كل قسط) ---
// كل contract_item يولّد nbrEcheance قسطًا. كل قسط = شهر واحد.
// هذا الجدول هو مصدر RETOUR matching وشاشة اقتطاعات الشهر.
exports.installments = (0, sqlite_core_1.sqliteTable)("installments", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    uuid: (0, sqlite_core_1.text)("uuid").notNull(),
    storeId: (0, sqlite_core_1.integer)("store_id")
        .notNull()
        .references(() => exports.stores.id, { onDelete: "cascade" }),
    contractItemId: (0, sqlite_core_1.integer)("contract_item_id")
        .notNull()
        .references(() => exports.contractItems.id, { onDelete: "cascade" }),
    contractId: (0, sqlite_core_1.integer)("contract_id")
        .notNull()
        .references(() => exports.contracts.id, { onDelete: "cascade" }),
    customerId: (0, sqlite_core_1.integer)("customer_id")
        .notNull()
        .references(() => exports.customers.id, { onDelete: "cascade" }),
    // Snapshots (قيم وقت إنشاء العقد — للمطابقة والعرض بدون JOIN)
    customerCcpSnapshot: (0, sqlite_core_1.text)("customer_ccp_snapshot").notNull(), // للـ RETOUR matching
    customerCcpKeySnapshot: (0, sqlite_core_1.text)("customer_ccp_key_snapshot").notNull(),
    customerNameSnapshot: (0, sqlite_core_1.text)("customer_name_snapshot").notNull(), // NOM PRENOM
    amount: (0, sqlite_core_1.real)("amount").notNull(), // مبلغ القسط (snapshot من contract_item)
    reference: (0, sqlite_core_1.text)("reference").notNull(), // مرجع البند الأب
    jourPrel: (0, sqlite_core_1.integer)("jour_prel").notNull(),
    sortOrder: (0, sqlite_core_1.integer)("sort_order").notNull(), // 1-based (القسط 1 من 12)
    // تاريخ الاستحقاق
    dueDate: (0, sqlite_core_1.text)("due_date").notNull(), // ISO date (e.g., "2026-10-30")
    dueMonth: (0, sqlite_core_1.integer)("due_month").notNull(), // 1-12 (denormalized for filtering)
    dueYear: (0, sqlite_core_1.integer)("due_year").notNull(), // denormalized
    // الحالة
    status: (0, sqlite_core_1.text)("status", {
        enum: [
            "pending", // لم يُقتطع بعد
            "deducted", // مقتطع بنجاح
            "rejected", // مرفوض
            "opposition", // معارضة
            "account_closed", // حساب مغلق
            "manual_paid", // دفع نقدي بديل
            "split",
        ],
    })
        .notNull()
        .default("pending"),
    // بيانات RETOUR (تُملأ عند الاستيراد)
    posteReference: (0, sqlite_core_1.text)("poste_reference"), // مرجع بريد الجزائر (للمرجعية فقط)
    processedAt: (0, sqlite_core_1.text)("processed_at"), // وقت استيراد RETOUR
    processedDate: (0, sqlite_core_1.text)("processed_date"), // التاريخ من RETOUR [51:61]
    // أعمدة المزامنة
    createdAt: (0, sqlite_core_1.text)("created_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    updatedAt: (0, sqlite_core_1.text)("updated_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    deletedAt: (0, sqlite_core_1.text)("deleted_at"),
    version: (0, sqlite_core_1.integer)("version").notNull().default(1),
    deviceId: (0, sqlite_core_1.integer)("device_id").references(() => exports.devices.id, {
        onDelete: "set null",
    }),
    splitParentId: (0, sqlite_core_1.integer)("split_parent_id"),
    splitIndex: (0, sqlite_core_1.integer)("split_index"),
    splitTotal: (0, sqlite_core_1.integer)("split_total"),
}, (t) => ({
    uuidIdx: (0, sqlite_core_1.uniqueIndex)("installments_uuid_idx").on(t.uuid),
    contractItemIdx: (0, sqlite_core_1.index)("installments_contract_item_idx").on(t.contractItemId),
    contractIdx: (0, sqlite_core_1.index)("installments_contract_idx").on(t.contractId),
    customerIdx: (0, sqlite_core_1.index)("installments_customer_idx").on(t.customerId),
    // شاشة اقتطاعات الشهر: فلترة بـ store + jour_prel + due_month + due_year
    storeJourMonthIdx: (0, sqlite_core_1.index)("installments_store_jour_month_idx").on(t.storeId, t.jourPrel, t.dueMonth, t.dueYear),
    // RETOUR matching: CCP + amount + due_month + due_year
    storeCcpAmountMonthIdx: (0, sqlite_core_1.index)("installments_store_ccp_amount_month_idx").on(t.storeId, t.customerCcpSnapshot, t.amount, t.dueMonth, t.dueYear),
    // فلترة بالحالة
    storeStatusIdx: (0, sqlite_core_1.index)("installments_store_status_idx").on(t.storeId, t.status),
}));
// --- payments: الدفعات النقدية (غير اقتطاعات CCP) ---
// دفعات يدوية: نقدي، شيك، تحويل. لها إيصالات.
exports.payments = (0, sqlite_core_1.sqliteTable)("payments", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    uuid: (0, sqlite_core_1.text)("uuid").notNull(),
    storeId: (0, sqlite_core_1.integer)("store_id")
        .notNull()
        .references(() => exports.stores.id, { onDelete: "cascade" }),
    customerId: (0, sqlite_core_1.integer)("customer_id")
        .notNull()
        .references(() => exports.customers.id, { onDelete: "cascade" }),
    contractItemId: (0, sqlite_core_1.integer)("contract_item_id").references(() => exports.contractItems.id, { onDelete: "set null" }),
    installmentId: (0, sqlite_core_1.integer)("installment_id").references(() => exports.installments.id, {
        onDelete: "set null",
    }),
    amount: (0, sqlite_core_1.real)("amount").notNull(),
    paymentMethod: (0, sqlite_core_1.text)("payment_method", {
        enum: ["cash", "check", "transfer", "other"],
    }).notNull(),
    paymentDate: (0, sqlite_core_1.text)("payment_date").notNull(), // ISO date
    receiptNumber: (0, sqlite_core_1.text)("receipt_number").notNull(), // auto-generated
    notes: (0, sqlite_core_1.text)("notes"),
    createdBy: (0, sqlite_core_1.integer)("created_by").references(() => exports.users.id, {
        onDelete: "set null",
    }),
    // أعمدة المزامنة
    createdAt: (0, sqlite_core_1.text)("created_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    updatedAt: (0, sqlite_core_1.text)("updated_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    deletedAt: (0, sqlite_core_1.text)("deleted_at"),
    version: (0, sqlite_core_1.integer)("version").notNull().default(1),
    deviceId: (0, sqlite_core_1.integer)("device_id").references(() => exports.devices.id, {
        onDelete: "set null",
    }),
}, (t) => ({
    uuidIdx: (0, sqlite_core_1.uniqueIndex)("payments_uuid_idx").on(t.uuid),
    receiptIdx: (0, sqlite_core_1.uniqueIndex)("payments_receipt_idx").on(t.storeId, t.receiptNumber),
    customerIdx: (0, sqlite_core_1.index)("payments_customer_idx").on(t.storeId, t.customerId),
    dateIdx: (0, sqlite_core_1.index)("payments_store_date_idx").on(t.storeId, t.paymentDate),
}));
// ============================================================
// نظام المراجع — Reference System
// ============================================================
// --- reference_sequences: عداد المراجع لكل محل+سنة ---
// في v1.0: صف واحد لكل (store_id, year). next_sequence يزيد مع كل عقد جديد.
// في v1.1: يبقى كـ high-water mark (أعلى تسلسل مُخصص) لتفادي تعارض عند طلب نطاقات جديدة.
exports.referenceSequences = (0, sqlite_core_1.sqliteTable)("reference_sequences", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    storeId: (0, sqlite_core_1.integer)("store_id")
        .notNull()
        .references(() => exports.stores.id, { onDelete: "cascade" }),
    year: (0, sqlite_core_1.integer)("year").notNull(),
    nextSequence: (0, sqlite_core_1.integer)("next_sequence").notNull().default(1),
    updatedAt: (0, sqlite_core_1.text)("updated_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
}, (t) => ({
    // صف واحد لكل (store_id, year)
    storeYearIdx: (0, sqlite_core_1.uniqueIndex)("reference_sequences_store_year_idx").on(t.storeId, t.year),
}));
// --- reference_allocations: نطاقات أرقام المراجع لكل جهاز ---
// في v1.0: صف واحد (الجهاز الحالي يملك النطاق كله 1..9999).
// في v1.1: كل جهاز يحجز نطاقًا (مثلاً 100 رقم) عند توفر الشبكة لتجنب تعارض المراجع.
// الجدول جاهز من v1.0 لتفادي migration في v1.1 — لكن منطق الحجز يُفعّل في v1.1.
exports.referenceAllocations = (0, sqlite_core_1.sqliteTable)("reference_allocations", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    storeId: (0, sqlite_core_1.integer)("store_id")
        .notNull()
        .references(() => exports.stores.id, { onDelete: "cascade" }),
    deviceId: (0, sqlite_core_1.integer)("device_id")
        .notNull()
        .references(() => exports.devices.id, { onDelete: "cascade" }),
    year: (0, sqlite_core_1.integer)("year").notNull(),
    rangeStart: (0, sqlite_core_1.integer)("range_start").notNull(), // e.g., 1
    rangeEnd: (0, sqlite_core_1.integer)("range_end").notNull(), // e.g., 100
    nextSequence: (0, sqlite_core_1.integer)("next_sequence").notNull(), // next available in this range
    allocatedAt: (0, sqlite_core_1.text)("allocated_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
    exhaustedAt: (0, sqlite_core_1.text)("exhausted_at"), // null = نشط، يُملأ عند next_sequence > range_end
}, (t) => ({
    // النطاق النشط لكل جهاز+سنة
    deviceYearActiveIdx: (0, sqlite_core_1.index)("ref_alloc_device_year_active_idx").on(t.storeId, t.deviceId, t.year, t.exhaustedAt),
}));
// ============================================================
// المزامنة — Sync Infrastructure
// ============================================================
// --- change_log: سجل تغييرات المزامنة ---
// في v1.0: يُكتب تلقائيًا بعد كل عملية كتابة على جداول الأعمال، لكن لا يُزامن.
//   بنية تحتية جاهزة لـ v1.1 — يضاف عميل المزامنة فقط.
//   الفائدة في v1.0: audit trail تفصيلي + إمكانية "undo" + ترقية سلسة لـ v1.1.
// في v1.1: عميل المزامنة يقرأ حيث synced_at IS NULL، يرفعها للسيرفر،
//   يجلب تغييرات الأجهزة/المحلات الأخرى، يطبّقها محليًا.
exports.changeLog = (0, sqlite_core_1.sqliteTable)("change_log", {
    id: (0, sqlite_core_1.integer)("id").primaryKey({ autoIncrement: true }),
    // السجل المتأثر
    uuid: (0, sqlite_core_1.text)("uuid").notNull(), // UUID of the affected business record
    tableName: (0, sqlite_core_1.text)("table_name").notNull(), // e.g., "customers", "contracts"
    operation: (0, sqlite_core_1.text)("operation", {
        enum: ["insert", "update", "delete"],
    }).notNull(),
    data: (0, sqlite_core_1.text)("data"), // JSON: full record state after the operation (null for delete)
    // تتبّع المنشأ
    storeId: (0, sqlite_core_1.integer)("store_id")
        .notNull()
        .references(() => exports.stores.id, { onDelete: "cascade" }),
    deviceId: (0, sqlite_core_1.integer)("device_id").references(() => exports.devices.id, {
        onDelete: "set null",
    }),
    // تتبّع المزامنة
    syncedAt: (0, sqlite_core_1.text)("synced_at"), // null حتى يُرفع للسيرفر بنجاح
    createdAt: (0, sqlite_core_1.text)("created_at")
        .notNull()
        .default((0, drizzle_orm_1.sql) `(CURRENT_TIMESTAMP)`),
}, (t) => ({
    // استعلام push في v1.1: entries حيث synced_at IS NULL
    storeUnsyncedIdx: (0, sqlite_core_1.index)("change_log_store_unsynced_idx").on(t.storeId, t.syncedAt),
    // استعلام بـ UUID السجل (إعادة تشغيل التاريخ / استرجاع سجل كامل)
    uuidIdx: (0, sqlite_core_1.index)("change_log_uuid_idx").on(t.uuid),
    // تنظيف بالعمر (حذف entries قديمة بعد المزامنة)
    storeCreatedIdx: (0, sqlite_core_1.index)("change_log_store_created_idx").on(t.storeId, t.createdAt),
}));
// ============================================================
// العلاقات — Relations
// ============================================================
exports.storesRelations = (0, drizzle_orm_1.relations)(exports.stores, ({ many }) => ({
    users: many(exports.users),
    devices: many(exports.devices),
    customers: many(exports.customers),
    products: many(exports.products),
    contracts: many(exports.contracts),
    payments: many(exports.payments),
    auditLogs: many(exports.auditLog),
    changeLogs: many(exports.changeLog),
    referenceAllocations: many(exports.referenceAllocations),
}));
exports.usersRelations = (0, drizzle_orm_1.relations)(exports.users, ({ one, many }) => ({
    store: one(exports.stores, { fields: [exports.users.storeId], references: [exports.stores.id] }),
    payments: many(exports.payments),
    auditLogs: many(exports.auditLog),
}));
exports.devicesRelations = (0, drizzle_orm_1.relations)(exports.devices, ({ one, many }) => ({
    store: one(exports.stores, { fields: [exports.devices.storeId], references: [exports.stores.id] }),
    changeLogs: many(exports.changeLog),
    referenceAllocations: many(exports.referenceAllocations),
}));
exports.customersRelations = (0, drizzle_orm_1.relations)(exports.customers, ({ one, many }) => ({
    store: one(exports.stores, { fields: [exports.customers.storeId], references: [exports.stores.id] }),
    contracts: many(exports.contracts),
    installments: many(exports.installments),
    payments: many(exports.payments),
}));
exports.productsRelations = (0, drizzle_orm_1.relations)(exports.products, ({ one, many }) => ({
    store: one(exports.stores, { fields: [exports.products.storeId], references: [exports.stores.id] }),
    contractItems: many(exports.contractItems),
}));
exports.contractsRelations = (0, drizzle_orm_1.relations)(exports.contracts, ({ one, many }) => ({
    store: one(exports.stores, { fields: [exports.contracts.storeId], references: [exports.stores.id] }),
    customer: one(exports.customers, {
        fields: [exports.contracts.customerId],
        references: [exports.customers.id],
    }),
    items: many(exports.contractItems),
    installments: many(exports.installments),
}));
exports.contractItemsRelations = (0, drizzle_orm_1.relations)(exports.contractItems, ({ one, many }) => ({
    store: one(exports.stores, {
        fields: [exports.contractItems.storeId],
        references: [exports.stores.id],
    }),
    contract: one(exports.contracts, {
        fields: [exports.contractItems.contractId],
        references: [exports.contracts.id],
    }),
    product: one(exports.products, {
        fields: [exports.contractItems.productId],
        references: [exports.products.id],
    }),
    installments: many(exports.installments),
    payments: many(exports.payments),
}));
exports.installmentsRelations = (0, drizzle_orm_1.relations)(exports.installments, ({ one }) => ({
    store: one(exports.stores, {
        fields: [exports.installments.storeId],
        references: [exports.stores.id],
    }),
    contractItem: one(exports.contractItems, {
        fields: [exports.installments.contractItemId],
        references: [exports.contractItems.id],
    }),
    contract: one(exports.contracts, {
        fields: [exports.installments.contractId],
        references: [exports.contracts.id],
    }),
    customer: one(exports.customers, {
        fields: [exports.installments.customerId],
        references: [exports.customers.id],
    }),
}));
exports.paymentsRelations = (0, drizzle_orm_1.relations)(exports.payments, ({ one }) => ({
    store: one(exports.stores, { fields: [exports.payments.storeId], references: [exports.stores.id] }),
    customer: one(exports.customers, {
        fields: [exports.payments.customerId],
        references: [exports.customers.id],
    }),
    contractItem: one(exports.contractItems, {
        fields: [exports.payments.contractItemId],
        references: [exports.contractItems.id],
    }),
    installment: one(exports.installments, {
        fields: [exports.payments.installmentId],
        references: [exports.installments.id],
    }),
    createdByUser: one(exports.users, {
        fields: [exports.payments.createdBy],
        references: [exports.users.id],
    }),
}));
exports.auditLogRelations = (0, drizzle_orm_1.relations)(exports.auditLog, ({ one }) => ({
    store: one(exports.stores, { fields: [exports.auditLog.storeId], references: [exports.stores.id] }),
    user: one(exports.users, { fields: [exports.auditLog.userId], references: [exports.users.id] }),
}));
exports.changeLogRelations = (0, drizzle_orm_1.relations)(exports.changeLog, ({ one }) => ({
    store: one(exports.stores, { fields: [exports.changeLog.storeId], references: [exports.stores.id] }),
    device: one(exports.devices, {
        fields: [exports.changeLog.deviceId],
        references: [exports.devices.id],
    }),
}));
exports.referenceAllocationsRelations = (0, drizzle_orm_1.relations)(exports.referenceAllocations, ({ one }) => ({
    store: one(exports.stores, {
        fields: [exports.referenceAllocations.storeId],
        references: [exports.stores.id],
    }),
    device: one(exports.devices, {
        fields: [exports.referenceAllocations.deviceId],
        references: [exports.devices.id],
    }),
}));
