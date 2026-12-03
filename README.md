
```
YasFacilite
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
│     ├─ categories
│     │  ├─ categories.controller.ts
│     │  ├─ categories.ipc.ts
│     │  ├─ categories.schema.ts
│     │  └─ categories.service.ts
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
│     │  ├─ collection.controller.ts
│     │  ├─ collection.ipc.ts
│     │  ├─ collection.schema.ts
│     │  ├─ collection.service.ts
│     │  ├─ collection.types.ts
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
├─ dist-electron1
│  ├─ backend
│  │  ├─ lib
│  │  │  ├─ auth.js
│  │  │  ├─ backup.js
│  │  │  ├─ dateUtils.js
│  │  │  ├─ db.js
│  │  │  ├─ deviceId.js
│  │  │  ├─ env.js
│  │  │  ├─ excelExport.js
│  │  │  ├─ ipcRegistry.js
│  │  │  ├─ licenseCrypto.js
│  │  │  ├─ logger.js
│  │  │  ├─ operatingMode.js
│  │  │  ├─ permissions.js
│  │  │  └─ sync.js
│  │  ├─ middleware
│  │  │  ├─ errors.js
│  │  │  ├─ ipcAuthGuard.js
│  │  │  ├─ ipcAuthorize.js
│  │  │  ├─ ipcErrorHandler.js
│  │  │  └─ ipcValidate.js
│  │  └─ modules
│  │     ├─ auth
│  │     │  ├─ auth.controller.js
│  │     │  ├─ auth.ipc.js
│  │     │  ├─ auth.schema.js
│  │     │  └─ auth.service.js
│  │     ├─ backup
│  │     │  ├─ backup.ipc.js
│  │     │  └─ backup.service.js
│  │     ├─ contracts
│  │     │  ├─ contracts.controller.js
│  │     │  ├─ contracts.ipc.js
│  │     │  ├─ contracts.schema.js
│  │     │  └─ contracts.service.js
│  │     ├─ customers
│  │     │  ├─ customers.controller.js
│  │     │  ├─ customers.ipc.js
│  │     │  ├─ customers.schema.js
│  │     │  └─ customers.service.js
│  │     ├─ debits
│  │     │  ├─ debits.controller.js
│  │     │  ├─ debits.ipc.js
│  │     │  ├─ debits.schema.js
│  │     │  └─ debits.service.js
│  │     ├─ licensing
│  │     │  ├─ licensing.controller.js
│  │     │  ├─ licensing.ipc.js
│  │     │  ├─ licensing.schema.js
│  │     │  └─ licensing.service.js
│  │     ├─ payments
│  │     │  ├─ payments.controller.js
│  │     │  ├─ payments.ipc.js
│  │     │  ├─ payments.schema.js
│  │     │  └─ payments.service.js
│  │     ├─ print
│  │     │  ├─ print.controller.js
│  │     │  ├─ print.ipc.js
│  │     │  ├─ print.schema.js
│  │     │  └─ print.service.js
│  │     ├─ products
│  │     │  ├─ products.controller.js
│  │     │  ├─ products.ipc.js
│  │     │  ├─ products.schema.js
│  │     │  └─ products.service.js
│  │     ├─ registerAllIpcHandlers.js
│  │     ├─ reports
│  │     │  ├─ reports.ipc.js
│  │     │  └─ reports.service.js
│  │     ├─ settings
│  │     │  ├─ settings.ipc.js
│  │     │  └─ settings.service.js
│  │     └─ system
│  │        └─ system.ipc.js
│  ├─ db
│  │  └─ schema.js
│  └─ frontend
│     └─ electron
│        ├─ main.js
│        └─ preload.js
├─ dist-electron2
│  ├─ backend
│  │  ├─ lib
│  │  │  ├─ auth.js
│  │  │  ├─ backup.js
│  │  │  ├─ dateUtils.js
│  │  │  ├─ db.js
│  │  │  ├─ deviceId.js
│  │  │  ├─ env.js
│  │  │  ├─ excelExport.js
│  │  │  ├─ ipcRegistry.js
│  │  │  ├─ licenseCrypto.js
│  │  │  ├─ logger.js
│  │  │  ├─ operatingMode.js
│  │  │  ├─ permissions.js
│  │  │  └─ sync.js
│  │  ├─ middleware
│  │  │  ├─ errors.js
│  │  │  ├─ ipcAuthGuard.js
│  │  │  ├─ ipcAuthorize.js
│  │  │  ├─ ipcErrorHandler.js
│  │  │  └─ ipcValidate.js
│  │  └─ modules
│  │     ├─ auth
│  │     │  ├─ auth.controller.js
│  │     │  ├─ auth.ipc.js
│  │     │  ├─ auth.schema.js
│  │     │  └─ auth.service.js
│  │     ├─ backup
│  │     │  ├─ backup.ipc.js
│  │     │  └─ backup.service.js
│  │     ├─ contracts
│  │     │  ├─ contracts.controller.js
│  │     │  ├─ contracts.ipc.js
│  │     │  ├─ contracts.schema.js
│  │     │  └─ contracts.service.js
│  │     ├─ customers
│  │     │  ├─ customers.controller.js
│  │     │  ├─ customers.ipc.js
│  │     │  ├─ customers.schema.js
│  │     │  └─ customers.service.js
│  │     ├─ debits
│  │     │  ├─ debits.controller.js
│  │     │  ├─ debits.ipc.js
│  │     │  ├─ debits.schema.js
│  │     │  └─ debits.service.js
│  │     ├─ licensing
│  │     │  ├─ licensing.controller.js
│  │     │  ├─ licensing.ipc.js
│  │     │  ├─ licensing.schema.js
│  │     │  └─ licensing.service.js
│  │     ├─ payments
│  │     │  ├─ payments.controller.js
│  │     │  ├─ payments.ipc.js
│  │     │  ├─ payments.schema.js
│  │     │  └─ payments.service.js
│  │     ├─ print
│  │     │  ├─ print.controller.js
│  │     │  ├─ print.ipc.js
│  │     │  ├─ print.schema.js
│  │     │  └─ print.service.js
│  │     ├─ products
│  │     │  ├─ products.controller.js
│  │     │  ├─ products.ipc.js
│  │     │  ├─ products.schema.js
│  │     │  └─ products.service.js
│  │     ├─ registerAllIpcHandlers.js
│  │     ├─ reports
│  │     │  ├─ collection.controller.js
│  │     │  ├─ collection.ipc.js
│  │     │  ├─ collection.schema.js
│  │     │  ├─ collection.service.js
│  │     │  ├─ collection.types.js
│  │     │  ├─ reports.ipc.js
│  │     │  └─ reports.service.js
│  │     ├─ settings
│  │     │  ├─ settings.ipc.js
│  │     │  └─ settings.service.js
│  │     └─ system
│  │        └─ system.ipc.js
│  ├─ db
│  │  └─ schema.js
│  └─ frontend
│     └─ electron
│        ├─ main.js
│        └─ preload.js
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
├─ public
│  ├─ algerie-poste-logo.png
│  ├─ yasfacilite-col.png
│  └─ yasfacilite.png
├─ README.md
├─ retour-demo.txt
├─ scripts
│  ├─ cleanup-change-log.ts
│  ├─ migrate.ts
│  ├─ seed-electron.js
│  ├─ seed-retour.ts
│  └─ seed.ts
├─ src
│  ├─ App.tsx
│  ├─ components
│  │  ├─ contracts
│  │  │  ├─ CategorySelect.tsx
│  │  │  └─ CreateContractItemModal.tsx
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
│  │  │  ├─ PrelevementForm.tsx
│  │  │  └─ PrelevementPrintModal.tsx
│  │  ├─ reports
│  │  │  └─ collectionSections.tsx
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
│  │  ├─ useMotionConfig.ts
│  │  ├─ usePermission.ts
│  │  └─ useTheme.ts
│  ├─ i18n
│  │  ├─ index.ts
│  │  └─ locales
│  │     ├─ ar.ts
│  │     └─ fr.ts
│  ├─ lib
│  │  ├─ animations.ts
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
├─ vite.config.mts
└─ yasser
   ├─ Newf10
   │  ├─ AchatsLST.fic
   │  ├─ AchatsLST.ndx
   │  ├─ ArticlesLST.fic
   │  ├─ ArticlesLST.ndx
   │  ├─ ClientsLST.fic
   │  ├─ ClientsLST.ndx
   │  ├─ FamAnnee.fic
   │  ├─ FamAnnee.ndx
   │  ├─ FamEtatCli.fic
   │  ├─ FamEtatCli.ndx
   │  ├─ FamWApc.FIC
   │  ├─ FamWApc.ndx
   │  ├─ FamWWilaya.FIC
   │  ├─ FamWWilaya.ndx
   │  ├─ LigneAchat.fic
   │  ├─ LigneAchat.ndx
   │  ├─ OrganismeLST.fic
   │  ├─ OrganismeLST.ndx
   │  ├─ ParamCnnx.fic
   │  ├─ ParamCnnx.ndx
   │  ├─ ParamServeur.FIC
   │  ├─ ParamServeur.ndx
   │  ├─ ReglementLST.fic
   │  ├─ ReglementLST.ndx
   │  ├─ Regularisation.fic
   │  ├─ Regularisation.ndx
   │  ├─ Societe.FIC
   │  ├─ Societe.mmo
   │  ├─ Societe.ndx
   │  ├─ TextLIG.fic
   │  ├─ TextLIG.ndx
   │  ├─ TextLST.fic
   │  ├─ TextLST.mmo
   │  ├─ TextLST.ndx
   │  ├─ TxFacilite.fic
   │  ├─ TxFacilite.ndx
   │  ├─ Utilisateurs.FIC
   │  └─ Utilisateurs.ndx
   ├─ Newf10.rar
   ├─ Newf101
   │  ├─ AchatsLST.fic
   │  ├─ AchatsLST.ndx
   │  ├─ ArticlesLST.fic
   │  ├─ ArticlesLST.ndx
   │  ├─ ClientsLST.fic
   │  ├─ ClientsLST.ndx
   │  ├─ FamAnnee.fic
   │  ├─ FamAnnee.ndx
   │  ├─ FamEtatCli.fic
   │  ├─ FamEtatCli.ndx
   │  ├─ FamWApc.FIC
   │  ├─ FamWApc.ndx
   │  ├─ FamWWilaya.FIC
   │  ├─ FamWWilaya.ndx
   │  ├─ LigneAchat.fic
   │  ├─ LigneAchat.ndx
   │  ├─ OrganismeLST.fic
   │  ├─ OrganismeLST.ndx
   │  ├─ ParamCnnx.fic
   │  ├─ ParamCnnx.ndx
   │  ├─ ParamServeur.FIC
   │  ├─ ParamServeur.ndx
   │  ├─ ReglementLST.fic
   │  ├─ ReglementLST.ndx
   │  ├─ Regularisation.fic
   │  ├─ Regularisation.ndx
   │  ├─ Societe.FIC
   │  ├─ Societe.mmo
   │  ├─ Societe.ndx
   │  ├─ TextLIG.fic
   │  ├─ TextLIG.ndx
   │  ├─ TextLST.fic
   │  ├─ TextLST.mmo
   │  ├─ TextLST.ndx
   │  ├─ TxFacilite.fic
   │  ├─ TxFacilite.ndx
   │  ├─ Utilisateurs.FIC
   │  └─ Utilisateurs.ndx
   ├─ Newf22
   │  ├─ AchatsLST.fic
   │  ├─ AchatsLST.ndx
   │  ├─ ArticlesLST.fic
   │  ├─ ArticlesLST.ndx
   │  ├─ ClientsLST.fic
   │  ├─ ClientsLST.ndx
   │  ├─ FamAnnee.fic
   │  ├─ FamAnnee.ndx
   │  ├─ FamEtatCli.fic
   │  ├─ FamEtatCli.ndx
   │  ├─ FamWApc.FIC
   │  ├─ FamWApc.ndx
   │  ├─ FamWWilaya.FIC
   │  ├─ FamWWilaya.ndx
   │  ├─ LigneAchat.fic
   │  ├─ LigneAchat.ndx
   │  ├─ OrganismeLST.fic
   │  ├─ OrganismeLST.ndx
   │  ├─ ParamCnnx.fic
   │  ├─ ParamCnnx.ndx
   │  ├─ ParamLocal.FIC
   │  ├─ ParamLocal.ndx
   │  ├─ ParamServeur.FIC
   │  ├─ ParamServeur.ndx
   │  ├─ ReglementLST.fic
   │  ├─ ReglementLST.ndx
   │  ├─ Regularisation.fic
   │  ├─ Regularisation.ndx
   │  ├─ Societe.FIC
   │  ├─ Societe.mmo
   │  ├─ Societe.ndx
   │  ├─ TextLIG.fic
   │  ├─ TextLIG.ndx
   │  ├─ TextLST.fic
   │  ├─ TextLST.mmo
   │  ├─ TextLST.ndx
   │  ├─ TxFacilite.fic
   │  ├─ TxFacilite.ndx
   │  ├─ Utilisateurs.FIC
   │  └─ Utilisateurs.ndx
   ├─ Newf22.rar
   ├─ NewFacilite 20220901.rar
   ├─ REUSLT 10.rar
   └─ REUSLT 22.rar

```