# YasFacilite — نظام تسيير الاقتطاعات CCP

تطبيق سطح المكتب (Electron + React + TypeScript + Drizzle/SQLite) لتسيير عقود التقسيط والاقتطاعات CCP لمحلات الأجهزة المنزلية في الجزائر.

## الحالة

**MVP قابل للتشغيل** ✅ — Electron main + backend فعلي (better-sqlite3 + bcrypt + drizzle) + React renderer + i18n عربي/فرنسي.

## التشغيل السريع

### المتطلبات
- Node.js 18+
- npm 9+
- على Windows: أدوات بناء Visual Studio (لـ better-sqlite3 + bcrypt)
- على Linux: `gcc g++ make python3` (متوفرة افتراضيًا على أغلب التوزيعات)

### الطريقة الأولى: سكربت جاهز

```bash
cd download
./start.sh              # بناء + تشغيل (وضع الإنتاج)
./start.sh --dev        # وضع التطوير (Vite + Electron معًا، hot reload)
./start.sh --build      # بناء فقط
./start.sh --headless   # بيئة بدون شاشة (xvfb)
```

### الطريقة الثانية: npm مباشرة

```bash
# 1) تثبيت (يُعيد بناء better-sqlite3 + bcrypt تلقائيًا عبر postinstall)
npm install

# 2) توليد migrations إن لم توجد
npx drizzle-kit generate --name init

# 3) بناء (electron main + renderer)
npm run build:electron    # tsc → dist-electron/
npm run build:renderer    # vite → dist/

# 4) تشغيل
electron .                 # أو: npm start (إن أضيف script)
# على Linux headless: electron . --disable-gpu --no-sandbox --disable-dev-shm-usage
```

### وضع التطوير (hot reload)

```bash
npm run dev
# يشغّل Vite dev server (port 5173) + tsc --watch + Electron يحمّل من Vite
```

## سكربتات npm

| الأمر | الوصف |
|---|---|
| `npm install` | تثبيت + `electron-rebuild` لـ better-sqlite3 + bcrypt (postinstall) |
| `npm run dev` | وضع التطوير: Vite + tsc --watch + Electron (concurrently) |
| `npm run build:renderer` | `vite build` → `dist/` |
| `npm run build:electron` | `tsc -p tsconfig.electron.json` → `dist-electron/` |
| `npm run typecheck` | فحص أنواع electron + renderer |
| `npm run db:generate` | `drizzle-kit generate` — توليد migrations من `db/schema.ts` |
| `npm run db:migrate` | تطبيق migrations على `data/app.sqlite` |
| `npm run db:seed` | بيانات أولية (dev): محل + مالك admin/admin123 + زبائن/منتجات |
| `npm run test:unit` | `vitest run` (مع إعادة بناء native modules) |
| `npm run test:e2e` | `playwright test` |
| `npm run dist:win` | بناء + `electron-builder --win --x64` → مثبّت NSIS |

## بنية المشروع

```
download/
├─ package.json              # جذر موحّد (frontend + backend + electron + scripts)
├─ tsconfig.json             # فحص أنواع الـ renderer (DOM)
├─ tsconfig.electron.json    # تجميع main process + backend → dist-electron/ (CJS)
├─ vite.config.mts           # Vite للـ renderer (base: "./")
├─ drizzle.config.ts         # drizzle-kit (sqlite, ./db/schema.ts)
├─ index.html                # نقطة دخول Vite
├─ tailwind.config.js
├─ postcss.config.js
├─ start.sh                  # سكربت تشغيل مساعد
│
├─ db/
│  └─ schema.ts              # Drizzle schema (المصدر الوحيد للحقيقة — 15 جدول)
│
├─ backend/                  # الـ backend (يُستورد من electron main + HTTP server)
│  ├─ lib/                   # auth, db, env, logger, permissions, sync, licenseCrypto, ...
│  ├─ middleware/            # ipcAuthGuard, ipcAuthorize, ipcValidate, ipcErrorHandler, errors
│  └─ modules/               # auth, customers, products, contracts, debits, payments,
│     └─ registerAllIpcHandlers.ts   # reports, backup, licensing, settings, system
│
├─ frontend/
│  └─ electron/
│     ├─ main.ts             # Electron main: initBackend() + createWindow()
│     └─ preload.ts          # contextBridge: window.yasfacile.invoke(channel, args)
│
├─ src/                      # الـ renderer (React)
│  ├─ App.tsx                # Router + Gates (Setup → License → Auth) + ToastContainer
│  ├─ main.tsx               # نقطة دخول React
│  ├─ components/            # gates + layout (Sidebar, Header, AppLayout) + ui (16)
│  ├─ hooks/                 # useIpcQuery, useIpcMutation, useTheme
│  ├─ i18n/                  # AR + FR namespaces + i18next init
│  ├─ lib/                   # transport, ipcClient, date, format, cn
│  ├─ pages/                 # LoginPage, DashboardPage, PlaceholderPage
│  ├─ store/                 # authStore, uiStore (Zustand)
│  ├─ styles/globals.css     # Tailwind + Glassmorphism + dark mode tokens (813 سطر)
│  └─ types/                 # enums, entities, ipc contract (40+ قناة)
│
├─ scripts/                  # tsx scripts
│  ├─ migrate.ts             # db:migrate
│  ├─ seed.ts                # db:seed (dev)
│  └─ cleanup-change-log.ts  # clean:change-log
│
├─ drizzle/migrations/       # SQL migrations (يُولّد بـ drizzle-kit generate)
├─ data/                     # app.sqlite (dev runtime)
├─ build/                    # أيقونة NSIS (build/icon.ico)
└─ dist-electron/            # build:electron output (main.js + backend compiled)
└─ dist/                     # build:renderer output (index.html + assets)
```

## كيف يعمل التطبيق

1. **Electron main** (`dist-electron/frontend/electron/main.js`):
   - `initBackend()`: `loadEnv` → `configureLogger` → `configureOperatingMode` → `initDatabase` (drizzle migrate) → `installIpcRegistry` → `registerAllIpcHandlers` (11 module).
   - يفتح نافذة 1280×800 تحمّل `dist/index.html` (prod) أو `http://localhost:5173` (dev).

2. **preload** (`dist-electron/frontend/electron/preload.js`):
   - يعرّض `window.yasfacile.invoke(channel, args)` مع whitelist (40+ قناة).

3. **renderer** (React, `dist/`):
   - `SetupGate` → إن لم يُهيّأ النظام (`auth:isInitialized` → false)، يعرض نموذج الإعداد الأولي (مالك + محل).
   - `LicenseGate` → يتحقق من الترخيص (offline، Ed25519).
   - `AuthGate` → يتحقق من الجلسة، يُوجّه لـ `/login`.
   - بعد تسجيل الدخول → `AppLayout` (Sidebar + Header) + الصفحة.

## قاعدة البيانات

- **SQLite** محلي في `userData/app.sqlite` (Electron) أو `data/app.sqlite` (dev via `DB_PATH`).
- **Drizzle ORM** + `better-sqlite3`. 15 جدولًا: stores, users, devices, app_settings, audit_log, license_table, customers, products, contracts, contract_items, installments, payments, reference_sequences, reference_allocations, change_log.
- **Migrations** في `drizzle/migrations/` (تُولّد من `db/schema.ts`).
- **Sync** (v1.1): جداول الأعمال تحمل أعمدة المزامنة (`uuid`, `store_id`, `device_id`, `version`, `deleted_at`) + جدول `change_log` — جاهزة لكن غير مُفعّلة في v1.0.

## الأمان

- كلمات المرور: **bcrypt** (12 salt rounds).
- الجلسات: token UUID + AsyncLocalStorage (HTTP) / in-memory (IPC).
- الترخيص: **Ed25519** signature + بصمة جهاز (node-machine-id SHA-256).
- الـ renderer: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: false` (لا electron في renderer).

## استكشاف الأخطاء

| المشكلة | الحل |
|---|---|
| `Cannot find module 'better-sqlite3'` / `bcrypt` | `npm install` (يُعيد بناءها عبر postinstall) أو `npx electron-rebuild -f -w better-sqlite3,bcrypt` |
| نافذة بيضاء / `ERR_FILE_NOT_FOUND` | شغّل `npm run build:renderer` + `npm run build:electron` |
| `Can't find meta/_journal.json` | `npx drizzle-kit generate --name init` (يولّد migrations) |
| خطأ migrations (جدول موجود) | احذف `userData/app.sqlite` (أو `data/app.sqlite`) وأعد التشغيل |
| GPU crashes على Linux server | أضف `--disable-gpu --no-sandbox --disable-dev-shm-usage` |
| نصوص تظهر كمفاتيح (`auth.setupTitle`) | أعد بناء الـ renderer — تم إصلاح i18next `nsSeparator: '.'` |

## الموجات اللاحقة

| الموجة | المحتوى |
|---|---|
| F2 | CustomersPage + ProductsPage (CRUD فعلي عبر IPC) |
| F3 | ContractsPage (خطة الأقساط، توليد installments، نظام المراجع FP+YY+NNNN) |
| F4 | DebitsPage (تصدير ETAT BALAYAGE xlsx، استيراد RETOUR + matching) |
| F5 | PaymentsPage + ReportsPage (الأرباح، الملخص الشهري) |
| F6 | SettingsPage + BackupPage + LicensePage |
| F7 | PrintPage (DEMANDE PRELEVEMENT) |
