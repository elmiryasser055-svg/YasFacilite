# FRONTEND_STRUCTURE.md — YasFacilite (الموجة F1)

> **الحالة:** الموجة F1 — الأساس المشترك. كل ما بعدها يعتمد عليها.
> **التاريخ:** 2026-11-14
> **مصدر الدخل:** `ProjectAnalysis.md` (تحليل المشروع) + `db/schema.ts` (قاعدة البيانات) + backend IPC handlers.

---

## 1. الغرض

هذه الوثيقة تشرح بنية الـ frontend الذي بنيناه في الموجة F1، وما الذي يجب بناؤه في الموجات اللاحقة (F2–F7). الـ F1 هو الأساس المشترك الذي لا يكرّر أي شيء: types، طبقة نقل موقّعة، i18n، stores، hooks، مكوّنات UI، layout، وgates.

كل صفحة (Customers، Products، Contracts، Debits، Payments، Reports، Backup، License، Settings) تُبنى فوق هذا الأساس دون لمسه.

---

## 2. شجرة المجلدات

```
frontend/
├─ electron/
│  ├─ main.ts          # نقطة دخول Electron + تهيئة backend
│  └─ preload.ts       # جسر contextBridge (window.yasfacile.invoke)
├─ src/
│  ├─ App.tsx          # Router + Gates + ToastContainer
│  ├─ main.tsx         # نقطة دخول React + i18n + globals.css
│  ├─ components/
│  │  ├─ gates/        # SetupGate, LicenseGate, AuthGate
│  │  ├─ layout/       # AppLayout, Sidebar, Header, PageHeader, navConfig
│  │  └─ ui/           # 16 مكوّن بدائي
│  ├─ hooks/           # useIpcQuery, useIpcMutation, useTheme, usePermission
│  ├─ i18n/
│  │  ├─ index.ts
│  │  └─ locales/
│  │     ├─ ar.ts      # عربي
│  │     └─ fr.ts      # فرنسي
│  ├─ lib/             # transport, ipcClient, date, format, permissions, cn
│  ├─ pages/
│  │  ├─ LoginPage.tsx
│  │  ├─ DashboardPage.tsx
│  │  └─ PlaceholderPage.tsx (يُستبدل في الموجات اللاحقة)
│  ├─ store/           # authStore (Zustand+persist), uiStore (theme/lang/sidebar)
│  ├─ styles/
│  │  └─ globals.css   # Glassmorphism + tokens + dark mode
│  └─ types/
│     ├─ enums.ts      # Role, Status, PaymentMethod, JourPrel, LicenseState, ...
│     ├─ entities.ts   # Store, User, Customer, Product, Contract, Installment, ...
│     ├─ ipc.ts        # IPC_CHANNELS + IpcContract (map) + IpcInput/Output<C>
│     └─ index.ts
├─ index.html
├─ package.json
├─ postcss.config.js
├─ tailwind.config.js
├─ tsconfig.json
└─ vite.config.mts
```

---

## 3. طبقات البيانات (هيكلة البيانات)

الـ frontend يتعامل مع 4 طبقات أنواع، كل واحدة فوق الأخرى:

```
types/enums.ts      (Level 0) → enumerations (Role, Status, PaymentMethod, ...)
       │
types/entities.ts   (Level 1) → DB rows (Store, User, Customer, Contract, Installment, ...)
       │
types/ipc.ts        (Level 2) → IPC_CHANNELS + IpcContract (map channel → input/output)
       │
hooks + lib/ipcClient.ts (Level 3) → typed API: ipcClient.customers.search(...)
```

### 3.1 القاعدة الذهبية

**أي استدعاء للـ backend يجب أن يمرّ عبر `ipcClient` أو الـ hooks.** لا يُستدعى `invoke` مباشرة خارج `lib/ipcClient.ts` و`hooks/useIpcQuery.ts`/`useIpcMutation.ts`. هذا يضمن:

- typesafe: خطأ TypeScript فورًا إن تغيّرت القناة.
- معالجة موحّدة للأخطاء (unwrap IpcResult + إعادة محاولة TransportError).
- إبطال cache موحّد بعد الـ mutations.

### 3.2 مثال كامل

```ts
// صفحة الزبائن (الموجة F2):
import { useIpcQuery, useIpcMutation, invalidateIpcQueryPrefix } from "@/hooks";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";

export function CustomersPage() {
  const { t } = useTranslation();
  const { data, isLoading } = useIpcQuery("customers:search", {
    query: "", page: 1, pageSize: 30,
  });

  const create = useIpcMutation("customers:create", {
    onSuccess: () => {
      toast.success(t("customers.created"));
      invalidateIpcQueryPrefix("customers:search");
    },
  });

  // ...
  return <DataTable rows={data?.items ?? []} ... />;
}
```

### 3.3 القنوات المغطّاة (مطابقة لـ backend)

كل قنوات الـ backend مغطّاة بالأنواع. الجدول الكامل في `types/ipc.ts` (interface `IpcContract`). القنوات الـ 40 موزّعة:

| module | channels | wave |
|---|---|---|
| auth | 5 | F1 |
| customers | 5 | F2 |
| products | 5 | F2 |
| contracts | 5 | F3 |
| debits | 4 | F4 |
| payments | 2 | F5 |
| reports | 2 | F5 |
| backup | 3 | F6 |
| licensing | 2 | F6 |
| settings | 3 | F6 |
| system | 5 | F1 |

---

## 4. الـ Gates (البوابات)

التسلسل عند الإقلاع:

```
App.tsx
  └─ BrowserRouter
      └─ <Route>
          └─ SetupGate          ← هل النظام مُهيّأ؟ (auth:isInitialized)
              └─ LicenseGate    ← هل الترخيص مفعّل؟ (license:status)
                  └─ AuthGate   ← هل توجد جلسة؟ (localStorage)
                      └─ AppLayout
                          └─ <Outlet /> (الصفحة)
```

| Gate | شرط المرور | عند الفشل |
|---|---|---|
| **SetupGate** | `auth:isInitialized === true` | يعرض شاشة الإعداد (`auth:setupInitial`) |
| **LicenseGate** | `license:status.state === "ACTIVE"` | يعرض شاشة التفعيل (`license:activate`) |
| **AuthGate** | `authStore.session !== null` | redirect إلى `/login` |

`LoginPage` خارج الـ AuthGate لكن داخل الـ SetupGate و LicenseGate (لا يمكن الدخول لشاشة تسجيل الدخول قبل الإعداد أو بدون ترخيص).

---

## 5. الـ Style (Glassmorphism)

`globals.css` يحتوي:

- **CSS Variables** كاملة (light + dark) للألوان، الحدود، الظلال، الـ radii، الـ transitions، الـ spacing.
- **ألوان الهوية:** Soft Blue `#B6DFED` · Midnight Navy `#002941` · Coral `#FD6E6E`.
- **Dark mode** عبر `class="dark"` على `<html>` (يتحكم به `uiStore.applyTheme`).
- **RTL/LTR** عبر `dir` على `<html>` (يتحكم به `changeLanguage`).
- **Glassmorphism utilities:** `yc-glass`, `yc-glass-strong`, `yc-card`.
- **زر classes:** `yc-btn-primary`, `yc-btn-secondary`, `yc-btn-accent`, `yc-btn-danger`, `yc-btn-success`, `yc-btn-warning`.
- **حقل classes:** `yc-input`.
- **جدول classes:** `yc-table`.
- **sidebar item:** `yc-sidebar-item` (مع `.active`).
- **animations:** `animate-fade-in`, `animate-fade-in-up`, `animate-fade-in-scale`, إلخ.

### قاعدة الكتابة

في المكونات نستعمل classes من globals.css + Tailwind utilities للتفاصيل. لا نكرّر قيم ألوان داخل className — نستعمل `var(--...)`.

---

## 6. الـ Hooks المتاحة

| Hook | الغرض | مثال |
|---|---|---|
| `useIpcQuery(channel, input, options)` | قراءة IPC + cache | `useIpcQuery("customers:search", {...})` |
| `useIpcMutation(channel, options)` | تعديل IPC + onSuccess/onError | `useIpcMutation("customers:create", { onSuccess: ... })` |
| `useTheme()` | الثيم + toggle | `const { theme, toggle } = useTheme();` |
| `useCan(perm)` | فحص صلاحية | `if (useCan("customers.create")) { ... }` |
| `useCanAny(perms)` | فحص صلاحية واحدة على الأقل | |
| `useIsOwner()` | هل المستخدم مالكًا | |
| `useRole()` | دور المستخدم الحالي | |

---

## 7. ما الذي يجب فعله في الموجات اللاحقة

| الموجة | الصفحات | ملاحظات |
|---|---|---|
| **F2** | CustomersPage, ProductsPage | CRUD + DataTable + بحث حيّ + modals |
| **F3** | ContractsPage | نموذج خطة الأقساط + معاينة بالـ `computeDFin`/`generateDueDates` |
| **F4** | DebitsPage | اختيار شهر/فئة + DataTable الأقساط + تصدير BALAYAGE + استيراد RETOUR |
| **F5** | PaymentsPage, ReportsPage | إيصالات + تقرير الأرباح + ملخص شهري |
| **F6** | SettingsPage, BackupPage, LicensePage | إعدادات + نسخ احتياطي + تفعيل |
| **F7** | PrintPage (طباعة DEMANDE PRELEVEMENT) | يحتاج backend handler جديد (`print:prelevement`) |

### كل صفحة تُبنى وفق الإطار التالي:

1. استبدال `PlaceholderPage` بصفحة فعلية في `pages/<Name>Page.tsx`.
2. استخدام `useIpcQuery` للقراءة + `useIpcMutation` للكتابة.
3. استخدام `PageHeader` + `Card` + `DataTable` + `Modal` + `ConfirmDialog`.
4. استخدام `react-hook-form` + Zod للنماذج.
5. `toast` للإشعارات + `invalidateIpcQueryPrefix` بعد الـ mutations.
6. إضافة مفتاح i18n جديد → ملفات `ar.ts` و `fr.ts` (نفس المفتاح في كليهما).

---

## 8. الصفحات الحالية في F1

| المسار | الصفحة | الحالة |
|---|---|---|
| `/login` | LoginPage | **كاملة** (نموذج + i18n + authStore + redirect) |
| `/dashboard` | DashboardPage | skeleton (placeholder للبطاقات، تُربط في F5) |
| `/customers` | PlaceholderPage | تُبنى في F2 |
| `/products` | PlaceholderPage | تُبنى في F2 |
| `/contracts` | PlaceholderPage | تُبنى في F3 |
| `/debits` | PlaceholderPage | تُبنى في F4 |
| `/payments` | PlaceholderPage | تُبنى في F5 |
| `/reports` | PlaceholderPage | تُبنى في F5 |
| `/backup` | PlaceholderPage | تُبنى في F6 |
| `/license` | PlaceholderPage | تُبنى في F6 |
| `/settings` | PlaceholderPage | تُبنى في F6 |

---

## 9. التشغيل

```bash
cd frontend
npm install
npm run dev          # Vite dev server على :5173
npm run typecheck    # فحص الأنواع
npm run build        # إنتاج dist/
```

في Electron:

```bash
# من جذر المشروع (الذي يحوي frontend/ و backend/)
npm run dev:renderer    # Vite
npm run dev:electron    # tsc --watch
npm run dev             # الجميع + electron .
```

> **ملاحظة:** للعمل دون backend فعلي (وضع التصميم)، يمكن تجاوز الـ Gates مؤقتًا. الـ `transport.ts` يرمي `TransportError` واضحة عند غياب `window.yasfacile` — يُظهرها PlaceholderPage في بطاقة فحص الـ IPC.

---

## 10. الخلاصة

الموجة F1 جاهزة كأساس. لا تحتوي على منطق أعمال (CRUD، تصدير، استيراد)، لكنها توفّر:

- ✅ هندسة أنواع موقّعة بالكامل (TypeScript strict).
- ✅ طبقة نقل موحّدة مع cache و retry.
- ✅ i18n كامل (AR/FR) + RTL/LTR تلقائي.
- ✅ style Glassmorphism مع dark mode.
- ✅ 16 مكوّن UI بدائي + layout + 3 gates.
- ✅ تشغيل كامل لدورة تسجيل الدخول (Setup → License → Login → Dashboard).

الخطوة التالية: الموجة F2 (الزبائن + الأجهزة) — أول صفحات أعمال فعلية فوق هذا الأساس.
