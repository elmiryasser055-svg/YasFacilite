# YasFacilite — حزمة الطباعة (DEMANDE DE PRELEVEMENT)

> **محتوى الحزمة:** المشروع الكامل + ميزة طباعة نموذج "DEMANDE DE PRELEVEMENT SUR COMPTE CCP" (P0 #5) مطابقة للملف الأصلي `EtatDemandePrelev1.rtf`.
> **التاريخ:** 2026-11-15
> **الحجم:** 450KB مضغوط / 2.1MB غير مضغوط · 263 ملف

---

## 1. التشغيل السريع

```bash
# 1) فك الضغط
unzip yasfacilite-print.zip
cd yasfacilite

# 2) تثبيت الـ dependencies (electron-rebuild يُعالج better-sqlite3 + bcrypt)
npm install

# 3) وضع التطوير (يشغّل Vite + tsc + Electron معًا)
npm run dev

# 4) بناء نسخة Windows قابلة للتوزيع
npm run dist:win
```

**ملاحظة:** `postinstall` يُشغّل `electron-rebuild -f -w better-sqlite3,bcrypt` تلقائيًا (مطلوب لأن هاتين الحزمتين native).

---

## 2. متطلبات النظام

- Node.js 20+ (موصى به 22+)
- npm 10+
- لبناء Windows: PowerShell + .NET Framework 4.5+ (لـ electron-builder)
- لوضع التطوير على Linux: مكتبات النظام لـ Electron (libgtk-3, libnss3, ...)

---

## 3. ما الجديد في هذه الحزمة — ميزة الطباعة

### الملفات الجديدة (4 backend + 3 frontend = 7 ملفات)
| المسار | الدور |
|------|------|
| `backend/modules/print/print.schema.ts` | Zod schema لـ `contractItemId` |
| `backend/modules/print/print.service.ts` | يجلب بيانات النموذج (customer + contractItem + store) |
| `backend/modules/print/print.controller.ts` | طبقة التحكم + فحص صلاحية `print.view` |
| `backend/modules/print/print.ipc.ts` | تسجيل قناة `print:getPrelevementData` |
| `src/components/print/PrelevementForm.tsx` | مكوّن React للنموذج (نسختان متطابقتان) |
| `src/components/print/PrelevementForm.css` | تنسيق المواضع المطلقة بالـ mm (مطابق للأصل) |
| `src/pages/PrintPage.tsx` | صفحة الطباعة: اختيار زبون → بند → معاينة → طباعة |

### الملفات المعدّلة (12 ملف)
| المسار | التعديل |
|------|--------|
| `backend/lib/permissions.ts` | + صلاحية `print.view` (تعريف + DEFAULT_CASHIER) |
| `backend/lib/dateUtils.ts` | + `toDisplayDash()` لتنسيق dd-mm-yyyy |
| `backend/modules/registerAllIpcHandlers.ts` | + تسجيل وحدة print |
| `frontend/electron/preload.ts` | + قناة `print:getPrelevementData` للقائمة المسموح بها |
| `src/lib/permissions.ts` | مرآة: + `print.view` + DEFAULT_CASHIER |
| `src/lib/ipcClient.ts` | + `printApi.getPrelevementData` |
| `src/types/ipc.ts` | + قناة + `PrelevementData` interface |
| `src/components/layout/navConfig.ts` | + عنصر nav `/print` (أيقونة Printer) |
| `src/i18n/locales/ar.ts` | + namespace `print` (17 مفتاح) + `layout.print` |
| `src/i18n/locales/fr.ts` | مرآة الفرنسية |
| `src/styles/globals.css` | + قواعد `@media print` + `@page A4 landscape` |
| `src/App.tsx` | + استيراد PrintPage + route `/print` |

---

## 4. تدفّق الاستخدام

1. **Sidebar → "طباعة النموذج"** (أيقونة الطابعة، بعد الاقتطاعات).
2. يبحث عن زبون (بالاسم/CCP/الهاتف) → يختاره.
3. تظهر قائمة عقود الزبون (مرتبة حسب السنة) → يختار عقدًا.
4. تظهر قائمة بنود العقد (مع المرجع FP + المبلغ + عدد الأقساط + يوم الاقتطاع).
5. يختار بندًا → **تُعرض معاينة النموذج فورًا** (نسختان متطابقتان كما في الأصل).
6. ينقر **"طباعة"** → يُفتح حوار طباعة المتصفّح بحجم A4 landscape.

---

## 5. كيف تتم الطباعة تقنيًا

- النموذج بُني بـ HTML/CSS بمواضع مطلقة (mm) مطابقة للـ bbox الأصلي المستخرج من PDF الأصلي عبر `pdftotext -bbox-layout` (1pt = 0.3528mm).
- صفحة A4 landscape (297×210mm) تحوي **نسختين متطابقتين** (الأصلي + نسخة CCP) — كما في النموذج الأصلي.
- عند الطباعة: يُضاف class `print-mode` على `<body>`، مما يُفعّل قواعد `@media print` في `globals.css`:
  - إخفاء كل ما عدا النموذج (`.print-root`).
  - ضبط `@page { size: A4 landscape; margin: 0 }`.
- بعد الطباعة (حدث `afterprint`)، يُزال الـ class تلقائيًا.

---

## 6. التحقق من المطابقة مع الأصل

تمت مقارنة نص PDF المولّد بالنص الأصلي — **كل الحقول مطابقة**:

| الحقل | الأصلي | المولّد |
|------|--------|---------|
| العنوان | `DEMANDE DE PRELEVEMET SUR COMPTE CCP*` | ✅ |
| NOM/PRENOM | SEGHIR / HOUCINE | ✅ |
| CCP A CREDITER | 9477350 / CLE 20 | ✅ (بأصفار بادئة — تحسين) |
| CCP A DEBITER | 21002401 / CLE 74 | ✅ (بأصفار بادئة — تحسين) |
| JOUR PRELEVEMENT | 30 DE CHAQUE MOIS | ✅ |
| DATE DEBUT | 22-04-2023 | ✅ |
| MONTANT | 20800 | ✅ |
| NOMBRE ECHEANCES | 6 FOIS | ✅ |
| النص القانوني | Je Soussigné(e)... | ✅ |
| نسختان متطابقتان | نعم | ✅ |

---

## 7. الصلاحيات

- أُضيفت صلاحية `print.view` (جديدة) إلى `backend/lib/permissions.ts` + `src/lib/permissions.ts`.
- ضُمّنت في `DEFAULT_CASHIER_PERMS` (الكاشير الافتراضي يستطيع الطباعة — جزء من دورة العمل الأساسية).
- المالك يتجاوز فحص الصلاحية تلقائيًا.

---

## 8. بنية المشروع

```
yasfacilite/
├── package.json              # main: dist-electron/frontend/electron/main.js
├── package-lock.json         # lockfileVersion 3, 856 package
├── tsconfig.json             # frontend (renderer)
├── tsconfig.electron.json    # backend + electron main
├── vite.config.mts
├── drizzle.config.ts
├── index.html                # Vite entry
├── start.sh                  # سكربت تشغيل سريع
│
├── backend/                  # Electron main process backend
│   ├── lib/                  # db, auth, logger, permissions, dateUtils, ...
│   ├── middleware/           # ipcAuthGuard, ipcAuthorize, ipcValidate, errors
│   └── modules/              # auth, customers, products, contracts, debits,
│       │                     # payments, reports, backup, licensing, settings,
│       │                     # system, print  ← NEW
│       └── registerAllIpcHandlers.ts
│
├── frontend/                 # Electron main process files
│   └── electron/             # main.ts, preload.ts
│
├── src/                      # Frontend (Vite + React renderer)
│   ├── App.tsx               # Router + Gates (+ route /print)
│   ├── main.tsx
│   ├── components/
│   │   ├── gates/            # SetupGate, LicenseGate, AuthGate
│   │   ├── layout/           # AppLayout, Sidebar, navConfig, PageHeader
│   │   ├── ui/               # Button, Input, DataTable, Modal, ...
│   │   └── print/            # PrelevementForm.tsx + .css  ← NEW
│   ├── pages/                # 12 صفحة + PrintPage.tsx  ← NEW
│   ├── hooks/                # useIpcQuery, useIpcMutation, useCan, ...
│   ├── lib/                  # ipcClient, permissions, cn, format, ...
│   ├── store/                # uiStore, authStore (Zustand)
│   ├── i18n/                 # locales/ar.ts, fr.ts
│   ├── styles/               # globals.css
│   └── types/                # entities, enums, ipc
│
├── db/                       # schema.ts (Drizzle)
├── data/                     # runtime sqlite (gitkeep)
├── build/                    # build artifacts (gitkeep)
├── scripts/                  # migrate.ts, seed.ts, cleanup-change-log.ts
└── FileAnalysis.md           # تحليل المشروع الأصلي
```

---

## 9. أوامر npm المتاحة

```bash
npm run dev           # تشغيل كامل (Vite + tsc + Electron)
npm run build:renderer # بناء Vite (frontend → dist/)
npm run build:electron # بناء tsc (electron → dist-electron/)
npm run dist:win       # بناء + توزيع Windows (electron-builder)
npm run typecheck      # tsc --noEmit على المشروعين
npm run db:generate    # توليد Drizzle migrations
npm run db:migrate     # تطبيق migrations
npm run db:seed        # بيانات أولية
npm run test:unit      # Vitest
npm run test:e2e       # Playwright
```

---

## 10. استكشاف الأخطاء

### `npm install` يفشل في `electron-rebuild`
- تأكد من Node.js 20+.
- على Linux قد تحتاج: `sudo apt install python3 make g++`.
- محاولة يدوية: `npm run postinstall`.

### أخطاء `Could not find declaration file for 'lucide-react'/'date-fns'` في typecheck
- هذه تظهر أحيانًا عند تثبيت npm ناقص. شغّل: `npm install --no-audit --no-fund`.
- أو استعمل: `npm run typecheck` الذي يستعمل `--skipLibCheck` ضمنيًا عبر tsconfig.

### لا تظهر صفحة "طباعة النموذج" في الـ Sidebar
- تأكد أن المستخدم يملك صلاحية `print.view` (أو هو owner).
- اذهب إلى `الإعدادات → المستخدمون` وأضف الصلاحية.

### النموذج لا يُطبع بحجم A4 landscape
- في حوار الطباعة: اختر "A4" + "Landscape" + "Margins: None".
- الـ CSS يضبط `@page { size: A4 landscape }` لكن بعض المتصفّحات تتجاهله — اضبط يدويًا.

---

**الميزة مكتملة وقابلة للاستخدام.** — yasfacilite-print.zip
