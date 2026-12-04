
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import {
  DatabaseBackup,
  FileUp,
  FileDown,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Modal,
} from "../../components/ui";
import { useIpcQuery, useIpcMutation, invalidateIpcQueryPrefix, useCan } from "../../hooks";
import { formatBytes, formatDateTime } from "../../lib/format";
import type {
  SyncStatusResult,
  SyncExportResult,
  SyncInspectFile,
  SyncImportResult,
} from "../../types";

const STATUS_CACHE_KEY = "sync:getStatus";

const inputClass =
  "w-full rounded-lg border border-[var(--border-light)] bg-[var(--bg-hover)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--color-primary-500)] disabled:cursor-not-allowed disabled:opacity-60";

// رسائل الخطأ: مفاتيح ترجمة معروفة تُترجم، وإلا تُعرض كما هي (رسائل عربية من الخدمة)
function translateError(
  err: unknown,
  t: ReturnType<typeof useTranslation>["t"],
): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (!msg) return t("errors.unknown");
  if (
    msg.startsWith("sync.") ||
    msg.startsWith("common.") ||
    msg.startsWith("errors.") ||
    msg.startsWith("settings.") ||
    msg.startsWith("validation.")
  ) {
    return t(msg as never) ?? msg;
  }
  return msg;
}

function sumRecord(rec: Record<string, number> | undefined): number {
  if (!rec) return 0;
  return Object.values(rec).reduce((a, b) => a + b, 0);
}

function PasswordField({
  label,
  hint,
  value,
  onChange,
  disabled,
  hasError,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  hasError?: boolean;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-[var(--text-muted)]">{label}</span>
      <input
        type="password"
        dir="ltr"
        autoComplete="new-password"
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass + (hasError ? " border-[var(--color-danger-500)]" : "")}
      />
      {hint && <span className="block text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </label>
  );
}

// ============================================================
// Page
// ============================================================
export function SyncSettings() {
  const { t } = useTranslation();
  const canView = useCan("sync.view");
  const canManage = useCan("sync.manage");

  const { data, isLoading, refetch } = useIpcQuery(
    "sync:getStatus",
    null as never,
    { cacheKey: STATUS_CACHE_KEY },
  );
  const status = data as SyncStatusResult | undefined;

  // ===== التصدير =====
  const [exportPassword, setExportPassword] = useState("");
  const [exportResult, setExportResult] = useState<SyncExportResult | null>(null);
  const exportMutation = useIpcMutation("sync:exportFile", {
    onSuccess: (res) => {
      const r = res as SyncExportResult;
      if (r.canceled) return;
      setExportResult(r);
      setExportPassword("");
      invalidateIpcQueryPrefix(STATUS_CACHE_KEY);
      refetch();
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // ===== تدفق الاستيراد: فحص → تأكيد → دمج → نتيجة =====
  const [importPassword, setImportPassword] = useState("");
  const [inspect, setInspect] = useState<SyncInspectFile | null>(null);
  const [importResult, setImportResult] = useState<SyncImportResult | null>(null);
  const inspectMutation = useIpcMutation("sync:inspectFile", {
    onSuccess: (res) => {
      const r = res as { canceled: boolean; file?: SyncInspectFile };
      if (r.canceled) return;
      setInspect(r.file ?? null);
    },
    onError: (err) => toast.error(translateError(err, t)),
  });
  const importMutation = useIpcMutation("sync:importFile", {
    onSuccess: (res) => {
      const r = res as SyncImportResult;
      if (r.canceled) return;
      setInspect(null);
      setImportResult(r);
      invalidateIpcQueryPrefix(STATUS_CACHE_KEY);
      refetch();
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  if (!canView) {
    return (
      <Card>
        <CardContent>
          <p className="text-sm text-[var(--text-muted)]">
            {t("common.noPermission")}
          </p>
        </CardContent>
      </Card>
    );
  }

  const lastImportSummary = status?.lastImportSummary ?? null;

  return (
    <div className="space-y-4">
      {/* ===== حالة المزامنة ===== */}
      <Card>
        <CardHeader title={t("sync.statusTitle")} />
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-[var(--border-light)] p-3">
              <p className="text-xs text-[var(--text-muted)]">{t("sync.device")}</p>
              <p className="mt-1 font-medium text-[var(--text-primary)]">
                {status?.device.name ?? "—"}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--border-light)] p-3">
              <p className="text-xs text-[var(--text-muted)]">{t("sync.store")}</p>
              <p className="mt-1 font-medium text-[var(--text-primary)]">
                {status?.store.name ?? "—"}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--border-light)] p-3">
              <p className="text-xs text-[var(--text-muted)]">{t("sync.appVersion")}</p>
              <p className="mt-1 font-medium text-[var(--text-primary)]" dir="ltr">
                {status?.appVersion ?? "—"}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-[var(--border-light)] p-3">
              <p className="text-xs text-[var(--text-muted)]">{t("sync.lastExport")}</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {status?.lastExportAt
                  ? formatDateTime(status.lastExportAt)
                  : t("sync.never")}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--border-light)] p-3">
              <p className="text-xs text-[var(--text-muted)]">{t("sync.lastImport")}</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {status?.lastImportAt
                  ? formatDateTime(status.lastImportAt)
                  : t("sync.never")}
              </p>
              {lastImportSummary && (lastImportSummary.errorCount > 0 || lastImportSummary.keptLocalStatus > 0) && (
                <p className="mt-1 flex items-center gap-1 text-xs text-[var(--color-warning-600)]">
                  <AlertTriangle className="h-3 w-3" />
                  {lastImportSummary.errorCount > 0
                    ? `${t("sync.conflicts")}: ${lastImportSummary.errorCount}`
                    : `${t("sync.keptLocal")}: ${lastImportSummary.keptLocalStatus}`}
                </p>
              )}
            </div>
          </div>
          {/* عدّ الصفوف */}
          {status && (
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["customers", status.counts.customers],
                  ["contracts", status.counts.contracts],
                  ["contract_items", status.counts.contract_items],
                  ["installments", status.counts.installments],
                  ["payments", status.counts.payments],
                  ["products", status.counts.products],
                  ["categories", status.counts.categories],
                ] as const
              ).map(([key, n]) => (
                <Badge key={key} color="blue" className="font-normal">
                  {t(`sync.table.${key}`)}: {n}
                </Badge>
              ))}
            </div>
          )}
          {isLoading && (
            <p className="text-sm text-[var(--text-muted)]">{t("common.loading")}</p>
          )}
        </CardContent>
      </Card>

      {/* ===== التصدير ===== */}
      {canManage && (
        <Card>
          <CardHeader title={t("sync.exportTitle")} />
          <CardContent className="space-y-4">
            <p className="text-sm text-[var(--text-secondary)]">
              {t("sync.exportHint")}
            </p>
            <PasswordField
              label={t("sync.password")}
              hint={t("sync.passwordHint")}
              value={exportPassword}
              onChange={setExportPassword}
              disabled={exportMutation.isLoading}
            />
            <div>
              <Button
                leftIcon={<FileDown className="h-4 w-4" />}
                onClick={() =>
                  exportMutation.mutateAsync({
                    password: exportPassword.trim() || undefined,
                  })
                }
                isLoading={exportMutation.isLoading}
                disabled={exportMutation.isLoading}
              >
                {t("sync.exportBtn")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ===== الاستيراد ===== */}
      {canManage && (
        <Card>
          <CardHeader title={t("sync.importTitle")} />
          <CardContent className="space-y-4">
            <p className="text-sm text-[var(--text-secondary)]">
              {t("sync.importHint")}
            </p>
            <PasswordField
              label={t("sync.importPassword")}
              value={importPassword}
              onChange={setImportPassword}
              disabled={inspectMutation.isLoading || importMutation.isLoading}
              hasError={inspect?.passwordError}
            />
            {inspect?.passwordError && (
              <p className="flex items-center gap-1 text-xs text-[var(--color-danger-600)]">
                <AlertTriangle className="h-3 w-3" />
                {t("sync.wrongPassword")}
              </p>
            )}
            <div>
              <Button
                leftIcon={<FileUp className="h-4 w-4" />}
                onClick={() =>
                  inspectMutation.mutateAsync({
                    password: importPassword.trim() || undefined,
                  })
                }
                isLoading={inspectMutation.isLoading}
                disabled={inspectMutation.isLoading}
              >
                {t("sync.importBtn")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ===== قواعد الدمج ===== */}
      <Card>
        <CardHeader title={t("sync.rulesTitle")} />
        <CardContent>
          <ul className="list-none space-y-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <li key={n} className="flex items-start gap-2 text-sm text-[var(--text-secondary)]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-primary-500)]" />
                <span>{t(`sync.rule${n}`)}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {/* ===== نافذة نجاح التصدير ===== */}
      {exportResult && (
        <Modal
          open
          onClose={() => setExportResult(null)}
          size="md"
          title={t("sync.exportedTitle")}
          footer={
            <Button onClick={() => setExportResult(null)}>
              {t("common.close")}
            </Button>
          }
        >
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-[var(--color-success-100)] p-2 text-[var(--color-success-600)]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div className="min-w-0 space-y-2">
                <p className="truncate font-mono text-sm text-[var(--text-primary)]" dir="ltr">
                  {exportResult.fileName}
                </p>
                <p className="text-sm text-[var(--text-secondary)]">
                  {t("sync.exportedHint")}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {t("sync.totalRows")}: {exportResult.totalRows ?? 0}
                </p>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* ===== نافذة تأكيد الاستيراد (بعد الفحص) ===== */}
      {inspect && !importResult && (
        <Modal
          open
          onClose={() => setInspect(null)}
          size="md"
          title={t("sync.confirmTitle")}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setInspect(null)}
                disabled={importMutation.isLoading}
              >
                {t("common.cancel")}
              </Button>
              <Button
                onClick={() =>
                  importMutation.mutateAsync({
                    password: importPassword.trim() || undefined,
                  })
                }
                isLoading={importMutation.isLoading}
                disabled={importMutation.isLoading}
              >
                {t("sync.confirmTitle")}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            {!inspect.storeMatches && (
              <div className="flex items-start gap-2 rounded-lg border border-[var(--color-warning-500)] bg-[var(--color-warning-50)] p-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warning-600)]" />
                <p className="text-xs text-[var(--color-warning-700)]">
                  {t("sync.storeMismatch")}
                </p>
              </div>
            )}
            <div className="space-y-1.5 text-sm">
              <p className="truncate font-mono text-[var(--text-primary)]" dir="ltr">
                {inspect.fileName}
              </p>
              <p className="text-[var(--text-muted)]">
                {t("sync.size")}: {formatBytes(inspect.sizeBytes)}
                {" · "}
                {t("sync.fromDevice")}: {inspect.exporterName}
              </p>
              <p className="text-[var(--text-muted)]">
                {t("sync.store")}: {inspect.storeName}
                {" · "}
                {t("sync.exportedAt")}: {formatDateTime(inspect.exportedAt)}
              </p>
            </div>
            <div className="rounded-lg bg-[var(--bg-hover)] p-3">
              <p className="mb-2 text-xs font-medium text-[var(--text-muted)]">
                {t("sync.totalRows")}: {inspect.totalRows}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(inspect.tableCounts).map(([key, n]) => (
                  <Badge key={key} color="blue" className="font-normal">
                    {t(`sync.table.${key}`)}: {n}
                  </Badge>
                ))}
              </div>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              {t("sync.confirmQuestion")}
            </p>
          </div>
        </Modal>
      )}

      {/* ===== نافذة نتيجة الاستيراد ===== */}
      {importResult?.summary && (
        <Modal
          open
          onClose={() => setImportResult(null)}
          size="md"
          title={t("sync.importDone")}
          footer={
            <Button onClick={() => setImportResult(null)}>
              {t("common.close")}
            </Button>
          }
        >
          <div className="space-y-3">
            <p className="truncate font-mono text-sm text-[var(--text-primary)]" dir="ltr">
              {importResult.fileName}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <StatBox label={t("sync.inserted")} value={sumRecord(importResult.summary.inserted)} color="green" />
              <StatBox label={t("sync.updated")} value={sumRecord(importResult.summary.updated)} color="blue" />
              <StatBox label={t("sync.skippedOlder")} value={importResult.summary.skippedOlder} />
              <StatBox label={t("sync.keptLocal")} value={importResult.summary.keptLocalStatus} />
              <StatBox label={t("sync.conflicts")} value={importResult.summary.errorCount} color={importResult.summary.errorCount > 0 ? "red" : undefined} />
              <StatBox label={t("sync.totalRows")} value={importResult.summary.totalRows} />
            </div>
            {importResult.summary.errorCount > 0 && (
              <div className="space-y-1.5 rounded-lg bg-[var(--bg-hover)] p-3">
                {importResult.summary.errors.map((e, i) => (
                  <p key={i} className="flex items-start gap-1.5 text-xs text-[var(--color-danger-600)]">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>
                      {t(`sync.table.${e.table}`)}: {e.message}
                    </span>
                  </p>
                ))}
                {importResult.summary.errorCount > importResult.summary.errors.length && (
                  <p className="text-xs text-[var(--text-muted)]">
                    +{importResult.summary.errorCount - importResult.summary.errors.length}
                  </p>
                )}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

// صندوق إحصاءة صغير داخل نافذة النتيجة
function StatBox({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color?: "green" | "blue" | "red";
}) {
  const colorClass =
    color === "green"
      ? "text-[var(--color-success-600)]"
      : color === "blue"
        ? "text-[var(--color-primary-600)]"
        : color === "red"
          ? "text-[var(--color-danger-600)]"
          : "text-[var(--text-primary)]";
  return (
    <div className="rounded-lg border border-[var(--border-light)] p-2.5 text-center">
      <p className={`text-lg font-semibold ${colorClass}`}>{value}</p>
      <p className="text-[11px] text-[var(--text-muted)]">{label}</p>
    </div>
  );
}