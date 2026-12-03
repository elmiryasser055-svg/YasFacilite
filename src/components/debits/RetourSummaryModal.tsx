import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Users } from "lucide-react";

import { Modal, Button, Badge } from "../ui";
import { formatDzd, formatDate } from "../../lib/format";
import type {
  RetourImportResult,
  RetourImportedCustomer,
  InstallmentStatus,
} from "../../types";

// شارة حالة القسط — نفس ألوان DebitsPage (نسخة محلية لتجنب دورة استيراد)
function StatusBadge({ status }: { status: InstallmentStatus }) {
  const { t } = useTranslation();
  const colorMap: Record<
    InstallmentStatus,
    "green" | "blue" | "amber" | "red" | "coral"
  > = {
    pending: "amber",
    deducted: "green",
    rejected: "red",
    opposition: "coral",
    account_closed: "red",
    manual_paid: "blue",
    // أصل مقسّم — لا يظهر في نتائج الاستيراد، للاتمامة فقط
    split: "blue",
  };
  return (
    <Badge color={colorMap[status]}>
      {t(`debits.status.${status}` as never)}
    </Badge>
  );
}

// مربّع عدّاد واحد في شبكة الملخص
function SummaryChip({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: "blue" | "green" | "red" | "amber" | "gray";
}) {
  const valueClass =
    color === "green"
      ? "text-[var(--color-success-600)]"
      : color === "red"
        ? "text-[var(--color-danger-600)]"
        : color === "amber"
          ? "text-[var(--color-warning-600)]"
          : "text-[var(--text-primary)]";
  return (
    <div className="rounded-lg bg-[var(--bg-hover)] px-3 py-2">
      <p className="truncate text-xs text-[var(--text-muted)]">{label}</p>
      <p className={"text-lg font-bold " + valueClass}>{value}</p>
    </div>
  );
}

// خلية الزبون: الاسم فوق + المرجع، وشارة «جزء i/N» لأجزاء القسط المقسّم
function CustomerRef({ c }: { c: RetourImportedCustomer }) {
  const { t } = useTranslation();
  return (
    <div className="min-w-0">
      <p className="truncate text-sm font-medium text-[var(--text-primary)]">
        {c.customerName}
      </p>
      <p className="truncate font-mono text-xs text-[var(--text-muted)]">
        {c.reference}
        {c.splitIndex != null && c.splitTotal != null && (
          <span className="mx-1 text-[var(--color-primary-600)]">
            · {t("debits.partOf", { index: c.splitIndex, total: c.splitTotal })}
          </span>
        )}
      </p>
    </div>
  );
}

// ثابت خارجي بمرجع مستقر — تجنب إنشاء [] جديد في كل render حين لا
// يرسل الباك-إند customers (مرجع متغير يُبطل useMemo بلا فائدة).
const EMPTY_CUSTOMERS: RetourImportedCustomer[] = [];

export function RetourSummaryModal({
  summary,
  onClose,
}: {
  summary: RetourImportResult;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  const summaryRows: Array<{
    label: string;
    value: number;
    color: "blue" | "green" | "red" | "amber" | "gray";
  }> = [
    { label: t("debits.importMatched"), value: summary.matched, color: "blue" },
    { label: t("debits.importDeducted"), value: summary.deducted, color: "green" },
    { label: t("debits.importRejected"), value: summary.rejected, color: "red" },
    { label: t("debits.importOpposition"), value: summary.opposition, color: "amber" },
    { label: t("debits.importAccountClosed"), value: summary.accountClosed, color: "amber" },
    { label: t("debits.importUnmatched"), value: summary.unmatched, color: "gray" },
    { label: t("debits.importErrors"), value: summary.parseErrors, color: "red" },
  ];

  // تفاصيل الأقساط المحدَّثة من الباك-إند. قد تكون undefined إن كان
  // debits.service.ts المنفَّذ قديمًا (بلا customers) — غالبًا لم يُنسخ
  // الملف أو لم يُعَد تشغيل التطبيق بعد نسخه: تغييرات الباك-إند لا تسري
  // بـ HMR. نتعامل معه كقائمة فارغة بدل الانهيار (الخطأ المُبلغ عنه كان
  // reading 'filter' of undefined هنا)، مع ملاحظة تشرح السبب.
  const customers = summary.customers ?? EMPTY_CUSTOMERS;
  // الزبائن المقتطع منهم + الحالات التي تحتاج متابعة
  const deducted = useMemo(
    () => customers.filter((c) => c.status === "deducted"),
    [customers]
  );
  const followUp = useMemo(
    () => customers.filter((c) => c.status !== "deducted"),
    [customers]
  );
  // الإجمالي بالسنتيم لتجنب كسور الفواصل العائمة ثم قسمة على 100
  const deductedTotal = useMemo(
    () =>
      deducted.reduce((sum, c) => sum + Math.round(c.amount * 100), 0) / 100,
    [deducted]
  );

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={t("debits.importSummary")}
      footer={<Button onClick={onClose}>{t("common.close")}</Button>}
    >
      <div className="space-y-4">
        {/* تفاصيل غير متوفرة — debits.service.ts المنفَّذ قديم: العدّادات
            تعمل، والجداول التفصيلية تظهر بعد نسخ الملف وإعادة التشغيل */}
        {!summary.customers && (
          <p className="rounded-lg border border-[var(--border-light)] bg-[var(--color-warning-100)] p-3 text-xs text-[var(--color-warning-700)]">
            {t("debits.importDetailsUnavailable")}
          </p>
        )}

        {/* الملخص العددي — شبكة مدمجة بدل القائمة الطولية */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {summaryRows.map((r) => (
            <SummaryChip
              key={r.label}
              label={r.label}
              value={r.value}
              color={r.color}
            />
          ))}
        </div>

        {/* الزبائن الذين تم اقتطاع منهم — التفاصيل الكاملة لكل قسط */}
        <div>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
            <Users className="h-4 w-4 text-[var(--color-success-600)]" />
            {t("debits.importDeductedTitle")}
            <span className="text-[var(--text-muted)]">({deducted.length})</span>
          </p>
          {deducted.length === 0 ? (
            <p className="mt-2 rounded-lg bg-[var(--bg-hover)] p-3 text-sm text-[var(--text-muted)]">
              {t("debits.importNoDeducted")}
            </p>
          ) : (
            <div className="mt-2 max-h-60 overflow-y-auto rounded-lg border border-[var(--border-light)]">
              <table className="yc-table">
                <thead>
                  <tr>
                    <th className="text-start">{t("debits.customer")}</th>
                    <th className="text-start">{t("debits.ccp")}</th>
                    <th className="text-end">{t("debits.amount")}</th>
                    <th className="text-start">{t("debits.dueDate")}</th>
                  </tr>
                </thead>
                <tbody>
                  {deducted.map((c) => (
                    <tr key={c.installmentId}>
                      <td>
                        <CustomerRef c={c} />
                      </td>
                      <td className="font-mono text-sm text-[var(--text-secondary)]">
                        {c.customerCcp}/{c.customerCcpKey}
                      </td>
                      <td className="text-end text-sm font-semibold text-[var(--text-primary)]">
                        {formatDzd(c.amount)}
                      </td>
                      <td className="font-mono text-xs text-[var(--text-secondary)]">
                        {formatDate(c.dueDate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[var(--border-light)]">
                    <td
                      colSpan={2}
                      className="text-start text-sm font-semibold text-[var(--text-primary)]"
                    >
                      {t("debits.importDeductedTotal")}
                    </td>
                    <td className="text-end font-semibold text-[var(--color-success-600)]">
                      {formatDzd(deductedTotal)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        {/* الحالات التي تحتاج متابعة — مرفوض/معارض/حساب مغلق */}
        {followUp.length > 0 && (
          <div>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
              <AlertTriangle className="h-4 w-4 text-[var(--color-warning-600)]" />
              {t("debits.importFollowupTitle")}
              <span className="text-[var(--text-muted)]">({followUp.length})</span>
            </p>
            <div className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-[var(--border-light)]">
              <table className="yc-table">
                <thead>
                  <tr>
                    <th className="text-start">{t("debits.customer")}</th>
                    <th className="text-start">{t("debits.ccp")}</th>
                    <th className="text-end">{t("debits.amount")}</th>
                    <th className="text-start">{t("debits.statusLabel")}</th>
                  </tr>
                </thead>
                <tbody>
                  {followUp.map((c) => (
                    <tr key={c.installmentId}>
                      <td>
                        <CustomerRef c={c} />
                      </td>
                      <td className="font-mono text-sm text-[var(--text-secondary)]">
                        {c.customerCcp}/{c.customerCcpKey}
                      </td>
                      <td className="text-end text-sm font-semibold text-[var(--text-primary)]">
                        {formatDzd(c.amount)}
                      </td>
                      <td>
                        <StatusBadge status={c.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}