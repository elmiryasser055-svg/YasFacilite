// frontend/src/pages/BackupPage.tsx
// YasFacilite — صفحة النسخ الاحتياطي (F6).
// إنشاء نسخة + قائمة النسخ المتوفرة + استعادة (مع تأكيد + تنبيه إعادة تشغيل).
//
// قنوات IPC:
//   - backup:create    → إنشاء نسخة (يحتاج صلاحية backup.export)
//   - backup:list      → قائمة النسخ (متاح للجميع)
//   - backup:restore   → استعادة نسخة (يحتاج صلاحية backup.import) — requiresRestart

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import {
  DatabaseBackup,
  Plus,
  RotateCcw,
  HardDrive,
  AlertTriangle,
  RefreshCw,
  FileArchive,
  CheckCircle2,
} from "lucide-react";

import { PageHeader } from "../components/layout/PageHeader";
import {
  Button,
  DataTable,
  Card,
  CardContent,
  EmptyState,
  Modal,
  Badge,
  type Column,
} from "../components/ui";
import {
  useIpcQuery,
  useIpcMutation,
  invalidateIpcQueryPrefix,
  useCan,
} from "../hooks";
import { formatBytes, formatDateTime } from "../lib/format";
import type { BackupFile } from "../types";

// ============================================================
// Page
// ============================================================
export function BackupPage() {
  const { t } = useTranslation();

  const canExport = useCan("backup.export");
  const canImport = useCan("backup.import");

  // قائمة النسخ
  const { data, isLoading, isFetching, refetch } = useIpcQuery(
    "backups:list",
    null as never,
    { cacheKey: "backups:list" }
  );

  const backups: BackupFile[] = data ?? [];

  // إنشاء نسخة
  const createMutation = useIpcMutation("backup:create", {
    onSuccess: () => {
      toast.success(t("backup.created"));
      invalidateIpcQueryPrefix("backups:list");
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // استعادة
  const [restoreTarget, setRestoreTarget] = useState<BackupFile | null>(null);
  const [restartAlert, setRestartAlert] = useState(false);

  const restoreMutation = useIpcMutation("backup:restore", {
    onSuccess: () => {
      toast.success(t("backup.restored"));
      setRestoreTarget(null);
      setRestartAlert(true);
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // ============================================================
  // Render
  // ============================================================
  return (
    <div className="space-y-5">
      <PageHeader
        title={t("backup.title")}
        description={t("backup.list")}
        icon={<DatabaseBackup className="h-5 w-5" />}
        actions={
          <>
            {canExport && (
              <Button
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => createMutation.mutateAsync(null as never)}
                isLoading={createMutation.isLoading}
                disabled={createMutation.isLoading}
              >
                {t("backup.create")}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => refetch()}
              isLoading={isFetching && !isLoading}
            >
              {t("common.refresh")}
            </Button>
          </>
        }
      />

      {/* معلومات النسخ الاحتياطي */}
      <Card>
        <CardContent>
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary-100)] text-[var(--color-primary-600)]">
              <HardDrive className="h-5 w-5" />
            </div>
            <div className="text-sm text-[var(--text-secondary)]">
              <p>
                {t("backup.list")} — {backups.length} {t("backup.title").toLowerCase()}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {canImport
                  ? t("backup.confirmRestore")
                  : t("common.noPermission")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* جدول النسخ المتوفرة */}
      <BackupsTable
        backups={backups}
        isLoading={isLoading}
        canRestore={canImport}
        isRestoring={restoreMutation.isLoading}
        onRestore={setRestoreTarget}
      />

      {/* نافذة تأكيد الاستعادة */}
      {restoreTarget && (
        <Modal
          open
          onClose={() => setRestoreTarget(null)}
          size="sm"
          title={t("backup.restore")}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setRestoreTarget(null)}
                disabled={restoreMutation.isLoading}
              >
                {t("common.cancel")}
              </Button>
              <Button
                variant="danger"
                onClick={() =>
                  restoreMutation.mutateAsync({
                    backupPath: restoreTarget.path,
                  })
                }
                isLoading={restoreMutation.isLoading}
                disabled={restoreMutation.isLoading}
              >
                {t("backup.restore")}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-[var(--color-danger-100)] p-2 text-[var(--color-danger-600)]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {t("backup.confirmRestore")}
                </p>
                <div className="rounded-lg bg-[var(--bg-hover)] p-2 font-mono text-xs text-[var(--text-secondary)]">
                  {restoreTarget.name}
                </div>
                <p className="text-xs text-[var(--color-warning-600)]">
                  {t("backup.restartRequired")}
                </p>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* نافذة تنبيه إعادة التشغيل بعد الاستعادة */}
      {restartAlert && (
        <Modal
          open
          onClose={() => setRestartAlert(false)}
          size="sm"
          title={t("backup.restored")}
          footer={
            <Button onClick={() => setRestartAlert(false)}>
              {t("common.close")}
            </Button>
          }
        >
          <div className="flex items-start gap-3">
            <div className="rounded-full bg-[var(--color-success-100)] p-2 text-[var(--color-success-600)]">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {t("backup.restored")}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {t("backup.restartRequired")}
              </p>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ============================================================
// جدول النسخ
// ============================================================
function BackupsTable({
  backups,
  isLoading,
  canRestore,
  isRestoring,
  onRestore,
}: {
  backups: BackupFile[];
  isLoading: boolean;
  canRestore: boolean;
  isRestoring: boolean;
  onRestore: (b: BackupFile) => void;
}) {
  const { t } = useTranslation();

  const columns: Column<BackupFile>[] = [
    {
      key: "name",
      header: t("backup.fileName"),
      sortValue: (b) => b.name,
      render: (b) => (
        <div className="flex items-center gap-2.5">
          <FileArchive className="h-5 w-5 shrink-0 text-[var(--color-primary-500)]" />
          <span className="font-mono text-sm font-medium text-[var(--text-primary)]">
            {b.name}
          </span>
        </div>
      ),
    },
    {
      key: "size",
      header: t("backup.fileSize"),
      sortValue: (b) => b.size,
      align: "end",
      render: (b) => (
        <Badge color="blue">{formatBytes(b.size)}</Badge>
      ),
    },
    {
      key: "date",
      header: t("backup.fileDate"),
      sortValue: (b) => b.date,
      render: (b) => (
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {formatDateTime(b.date)}
        </span>
      ),
    },
  ];

  return (
    <DataTable<BackupFile>
      columns={columns}
      rows={backups}
      rowKey={(b) => b.path}
      isLoading={isLoading}
      loadingRows={4}
      emptyTitle={t("backup.noBackups")}
      emptyDescription={t("backup.create")}
      emptyIcon={<DatabaseBackup className="h-8 w-8" />}
      toolbar={
        <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <HardDrive className="h-4 w-4" />
          <span>
            {backups.length} {t("backup.title")}
          </span>
        </div>
      }
      rowActions={(b) =>
        canRestore ? (
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => onRestore(b)}
            disabled={isRestoring}
          >
            {t("backup.restore")}
          </Button>
        ) : null
      }
    />
  );
}

// ============================================================
// Helpers
// ============================================================
function translateError(
  err: string | Error,
  t: ReturnType<typeof useTranslation>["t"]
): string {
  const msg = err instanceof Error ? err.message : err;
  if (!msg) return t("errors.unknown");
  if (msg.startsWith("backup.") || msg.startsWith("common.") || msg.startsWith("errors.")) {
    return t(msg as never) ?? msg;
  }
  return msg;
}
