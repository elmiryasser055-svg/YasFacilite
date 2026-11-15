# YasFacilite — Frontend (الموجة F1)

نظام تسيير الاقتطاعات CCP لمحلات التقسيط — واجهة React + TypeScript + Electron.

## الحالة

**الموجة F1 (الأساس المشترك) — مكتملة.**

تتضمن: types، طبقة نقل IPC موقّعة، i18n (AR/FR)، stores (auth/ui)، hooks (useIpcQuery/useIpcMutation/useTheme/usePermission)، 16 مكوّن UI، layout (Sidebar/Header/PageHeader)، 3 gates (Setup/License/Auth)، صفحة Login كاملة، و Dashboard skeleton.

## البنية

راجع [`FRONTEND_STRUCTURE.md`](./FRONTEND_STRUCTURE.md) للتفاصيل الكاملة.

```
frontend/
├─ electron/           # main.ts + preload.ts
├─ src/
│  ├─ components/      # gates + layout + ui (16 primitives)
│  ├─ hooks/           # useIpcQuery, useIpcMutation, useTheme, usePermission
│  ├─ i18n/            # AR + FR namespaces
│  ├─ lib/             # transport, ipcClient, date, format, permissions, cn
│  ├─ pages/           # LoginPage + DashboardPage + PlaceholderPage
│  ├─ store/           # authStore + uiStore (Zustand)
│  ├─ styles/          # globals.css (Glassmorphism)
│  └─ types/           # enums + entities + ipc contract
└─ ...
```

## التشغيل

```bash
cd frontend
npm install
npm run dev          # Vite على :5173
npm run typecheck    # فحص الأنواع
npm run build        # إنتاج dist/
```

## الـ Stack

- React 18 + TypeScript 5.5 (strict)
- Vite 5.4 (ESM — `.mts`)
- Tailwind 3.4 + PostCSS
- Zustand 4.5 (+ persist) للحالة
- i18next 23 + react-i18next 15
- react-router-dom 6.26
- react-hook-form 7 + zod 3 للنماذج
- react-hot-toast 2 للإشعارات
- lucide-react للأيقونات
- date-fns 3 لحساب التواريخ

## الـ Style

Glassmorphism (Midnight Navy + Soft Blue + Coral) مع:
- Light/Dark mode عبر `class="dark"` على `<html>`.
- RTL/LTR تلقائي حسب اللغة.
- Tokens في `globals.css` كـ CSS variables.

## الموجات اللاحقة

| الموجة | المحتوى |
|---|---|
| F2 | CustomersPage + ProductsPage (CRUD) |
| F3 | ContractsPage (نموذج خطة الأقساط + معاينة) |
| F4 | DebitsPage (شاشة الأقساط + تصدير BALAYAGE + استيراد RETOUR) |
| F5 | PaymentsPage + ReportsPage |
| F6 | SettingsPage + BackupPage + LicensePage |
| F7 | PrintPage (طباعة DEMANDE PRELEVEMENT) |
