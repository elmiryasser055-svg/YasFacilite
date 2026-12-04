
import { withValidation } from "../../middleware/ipcValidate";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { requirePermission } from "../../middleware/ipcAuthorize";
import { syncExportSchema, syncFileSchema } from "./sync.schema";
import * as syncService from "./sync.service";

// sync:getStatus — حالة المزامنة (يتطلب مصادقة)
export const getStatusController = requireAuth(async (_input?: unknown) =>
  syncService.getSyncStatus()
);

// sync:exportFile — تصدير ملف المزامنة (sync.manage)
export const exportFileController = requireAuth(
  requirePermission(
    "sync.manage",
    async (input: unknown, session) =>
      withValidation(syncExportSchema, (validInput) =>
        syncService.exportSyncFile(validInput, session)
      )(input)
  )
);

// sync:inspectFile — فحص الملف وعرض ملخصه قبل التطبيق (sync.view)
export const inspectFileController = requireAuth(
  requirePermission(
    "sync.view",
    async (input: unknown) =>
      withValidation(syncFileSchema, (validInput) =>
        syncService.inspectSyncFile(validInput)
      )(input)
  )
);

// sync:importFile — استيراد ودمج ملف المزامنة (sync.manage)
export const importFileController = requireAuth(
  requirePermission(
    "sync.manage",
    async (input: unknown, session) =>
      withValidation(syncFileSchema, (validInput) =>
        syncService.importSyncFile(validInput, session)
      )(input)
  )
);