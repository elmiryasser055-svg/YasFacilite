"use strict";
// backend/modules/registerAllIpcHandlers.ts
// يجمع تسجيل كل الموديولات. يُستدعى من main.ts بعد installIpcRegistry.
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerAllIpcHandlers = registerAllIpcHandlers;
const auth_ipc_1 = require("./auth/auth.ipc");
const customers_ipc_1 = require("./customers/customers.ipc");
const products_ipc_1 = require("./products/products.ipc");
const contracts_ipc_1 = require("./contracts/contracts.ipc");
const debits_ipc_1 = require("./debits/debits.ipc");
const payments_ipc_1 = require("./payments/payments.ipc");
const reports_ipc_1 = require("./reports/reports.ipc");
const backup_ipc_1 = require("./backup/backup.ipc");
const licensing_ipc_1 = require("./licensing/licensing.ipc");
const settings_ipc_1 = require("./settings/settings.ipc");
const system_ipc_1 = require("./system/system.ipc");
const print_ipc_1 = require("./print/print.ipc");
const collection_ipc_1 = require("./reports/collection.ipc");
function registerAllIpcHandlers() {
    (0, auth_ipc_1.registerAuthIpcHandlers)();
    (0, customers_ipc_1.registerCustomersIpcHandlers)();
    (0, products_ipc_1.registerProductsIpcHandlers)();
    (0, contracts_ipc_1.registerContractsIpcHandlers)();
    (0, debits_ipc_1.registerDebitsIpcHandlers)();
    (0, payments_ipc_1.registerPaymentsIpcHandlers)();
    (0, reports_ipc_1.registerReportsIpcHandlers)();
    (0, backup_ipc_1.registerBackupIpcHandlers)();
    (0, licensing_ipc_1.registerLicensingIpcHandlers)();
    (0, settings_ipc_1.registerSettingsIpcHandlers)();
    (0, system_ipc_1.registerSystemIpcHandlers)();
    (0, print_ipc_1.registerPrintIpcHandlers)();
    (0, collection_ipc_1.registerCollectionReportsIpc)();
}
