
```
yasfacilite
├─ backend
│  ├─ lib
│  │  ├─ auth.ts
│  │  ├─ backup.ts
│  │  ├─ dateUtils.ts
│  │  ├─ db.ts
│  │  ├─ deviceId.ts
│  │  ├─ env.ts
│  │  ├─ excelExport.ts
│  │  ├─ ipcRegistry.ts
│  │  ├─ licenseCrypto.ts
│  │  ├─ logger.ts
│  │  ├─ operatingMode.ts
│  │  ├─ permissions.ts
│  │  └─ sync.ts
│  ├─ middleware
│  │  ├─ errors.ts
│  │  ├─ ipcAuthGuard.ts
│  │  ├─ ipcAuthorize.ts
│  │  ├─ ipcErrorHandler.ts
│  │  └─ ipcValidate.ts
│  └─ modules
│     ├─ auth
│     │  ├─ auth.controller.ts
│     │  ├─ auth.ipc.ts
│     │  ├─ auth.schema.ts
│     │  └─ auth.service.ts
│     ├─ backup
│     │  ├─ backup.ipc.ts
│     │  └─ backup.service.ts
│     ├─ contracts
│     │  ├─ contracts.controller.ts
│     │  ├─ contracts.ipc.ts
│     │  ├─ contracts.schema.ts
│     │  └─ contracts.service.ts
│     ├─ customers
│     │  ├─ customers.controller.ts
│     │  ├─ customers.ipc.ts
│     │  ├─ customers.schema.ts
│     │  └─ customers.service.ts
│     ├─ debits
│     │  ├─ debits.controller.ts
│     │  ├─ debits.ipc.ts
│     │  ├─ debits.schema.ts
│     │  └─ debits.service.ts
│     ├─ licensing
│     │  ├─ licensing.controller.ts
│     │  ├─ licensing.ipc.ts
│     │  ├─ licensing.schema.ts
│     │  └─ licensing.service.ts
│     ├─ payments
│     │  ├─ payments.controller.ts
│     │  ├─ payments.ipc.ts
│     │  ├─ payments.schema.ts
│     │  └─ payments.service.ts
│     ├─ print
│     │  ├─ print.controller.ts
│     │  ├─ print.ipc.ts
│     │  ├─ print.schema.ts
│     │  └─ print.service.ts
│     ├─ products
│     │  ├─ products.controller.ts
│     │  ├─ products.ipc.ts
│     │  ├─ products.schema.ts
│     │  └─ products.service.ts
│     ├─ registerAllIpcHandlers.ts
│     ├─ reports
│     │  ├─ reports.ipc.ts
│     │  └─ reports.service.ts
│     ├─ settings
│     │  ├─ settings.ipc.ts
│     │  └─ settings.service.ts
│     └─ system
│        └─ system.ipc.ts
├─ build
├─ data
├─ db
│  └─ schema.ts
├─ drizzle
├─ drizzle.config.ts
├─ FileAnalysis.md
├─ frontend
│  ├─ electron
│  │  ├─ main.ts
│  │  └─ preload.ts
│  ├─ FRONTEND_STRUCTURE.md
│  ├─ index.html
│  ├─ package-lock.json
│  ├─ package.json
│  ├─ postcss.config.js
│  ├─ README.md
│  ├─ src
│  │  ├─ App.tsx
│  │  ├─ components
│  │  │  ├─ gates
│  │  │  │  ├─ AuthGate.tsx
│  │  │  │  ├─ LicenseGate.tsx
│  │  │  │  └─ SetupGate.tsx
│  │  │  ├─ layout
│  │  │  │  ├─ AppLayout.tsx
│  │  │  │  ├─ Header.tsx
│  │  │  │  ├─ navConfig.ts
│  │  │  │  ├─ PageHeader.tsx
│  │  │  │  └─ Sidebar.tsx
│  │  │  └─ ui
│  │  │     ├─ Badge.tsx
│  │  │     ├─ Button.tsx
│  │  │     ├─ Card.tsx
│  │  │     ├─ ConfirmDialog.tsx
│  │  │     ├─ DataTable.tsx
│  │  │     ├─ DatePicker.tsx
│  │  │     ├─ EmptyState.tsx
│  │  │     ├─ FieldError.tsx
│  │  │     ├─ index.ts
│  │  │     ├─ Input.tsx
│  │  │     ├─ Label.tsx
│  │  │     ├─ Modal.tsx
│  │  │     ├─ Pagination.tsx
│  │  │     ├─ Select.tsx
│  │  │     ├─ Skeleton.tsx
│  │  │     ├─ Spinner.tsx
│  │  │     ├─ StatCard.tsx
│  │  │     ├─ Tabs.tsx
│  │  │     ├─ Textarea.tsx
│  │  │     └─ Toast.tsx
│  │  ├─ hooks
│  │  │  ├─ index.ts
│  │  │  ├─ useIpcMutation.ts
│  │  │  ├─ useIpcQuery.ts
│  │  │  ├─ usePermission.ts
│  │  │  └─ useTheme.ts
│  │  ├─ i18n
│  │  │  ├─ index.ts
│  │  │  └─ locales
│  │  │     ├─ ar.ts
│  │  │     └─ fr.ts
│  │  ├─ lib
│  │  │  ├─ cn.ts
│  │  │  ├─ date.ts
│  │  │  ├─ format.ts
│  │  │  ├─ ipcClient.ts
│  │  │  ├─ permissions.ts
│  │  │  └─ transport.ts
│  │  ├─ main.tsx
│  │  ├─ pages
│  │  │  ├─ DashboardPage.tsx
│  │  │  ├─ LoginPage.tsx
│  │  │  └─ PlaceholderPage.tsx
│  │  ├─ store
│  │  │  ├─ authStore.ts
│  │  │  └─ uiStore.ts
│  │  ├─ styles
│  │  │  └─ globals.css
│  │  └─ types
│  │     ├─ entities.ts
│  │     ├─ enums.ts
│  │     ├─ index.ts
│  │     └─ ipc.ts
│  ├─ tailwind.config.js
│  ├─ tsconfig.json
│  └─ vite.config.mts
├─ index.html
├─ package-lock.json
├─ package.json
├─ postcss.config.js
├─ PRINT_FEATURE_README.md
├─ README.md
├─ scripts
│  ├─ cleanup-change-log.ts
│  ├─ migrate.ts
│  └─ seed.ts
├─ src
│  ├─ App.tsx
│  ├─ components
│  │  ├─ gates
│  │  │  ├─ AuthGate.tsx
│  │  │  ├─ LicenseGate.tsx
│  │  │  └─ SetupGate.tsx
│  │  ├─ layout
│  │  │  ├─ AppLayout.tsx
│  │  │  ├─ Header.tsx
│  │  │  ├─ navConfig.ts
│  │  │  ├─ PageHeader.tsx
│  │  │  └─ Sidebar.tsx
│  │  ├─ print
│  │  │  ├─ PrelevementForm.css
│  │  │  └─ PrelevementForm.tsx
│  │  └─ ui
│  │     ├─ Badge.tsx
│  │     ├─ Button.tsx
│  │     ├─ Card.tsx
│  │     ├─ ConfirmDialog.tsx
│  │     ├─ DataTable.tsx
│  │     ├─ DatePicker.tsx
│  │     ├─ EmptyState.tsx
│  │     ├─ FieldError.tsx
│  │     ├─ index.ts
│  │     ├─ Input.tsx
│  │     ├─ Label.tsx
│  │     ├─ Modal.tsx
│  │     ├─ Pagination.tsx
│  │     ├─ Select.tsx
│  │     ├─ Skeleton.tsx
│  │     ├─ Spinner.tsx
│  │     ├─ StatCard.tsx
│  │     ├─ Tabs.tsx
│  │     ├─ Textarea.tsx
│  │     └─ Toast.tsx
│  ├─ hooks
│  │  ├─ index.ts
│  │  ├─ useDebounce.ts
│  │  ├─ useIpcMutation.ts
│  │  ├─ useIpcQuery.ts
│  │  ├─ usePermission.ts
│  │  └─ useTheme.ts
│  ├─ i18n
│  │  ├─ index.ts
│  │  └─ locales
│  │     ├─ ar.ts
│  │     └─ fr.ts
│  ├─ lib
│  │  ├─ cn.ts
│  │  ├─ date.ts
│  │  ├─ format.ts
│  │  ├─ ipcClient.ts
│  │  ├─ ipcSessionGuard.ts
│  │  ├─ permissions.ts
│  │  ├─ translateError.ts
│  │  └─ transport.ts
│  ├─ main.tsx
│  ├─ pages
│  │  ├─ BackupPage.tsx
│  │  ├─ ContractsPage.tsx
│  │  ├─ CustomersPage.tsx
│  │  ├─ DashboardPage.tsx
│  │  ├─ DebitsPage.tsx
│  │  ├─ LicensePage.tsx
│  │  ├─ LoginPage.tsx
│  │  ├─ PaymentsPage.tsx
│  │  ├─ PlaceholderPage.tsx
│  │  ├─ PrintPage.tsx
│  │  ├─ ProductsPage.tsx
│  │  ├─ ReportsPage.tsx
│  │  └─ SettingsPage.tsx
│  ├─ store
│  │  ├─ authStore.ts
│  │  └─ uiStore.ts
│  ├─ styles
│  │  └─ globals.css
│  └─ types
│     ├─ entities.ts
│     ├─ enums.ts
│     ├─ index.ts
│     └─ ipc.ts
├─ start.sh
├─ tailwind.config.js
├─ tsconfig.electron.json
├─ tsconfig.json
└─ vite.config.mts

```