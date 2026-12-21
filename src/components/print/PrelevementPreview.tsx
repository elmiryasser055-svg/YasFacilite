// frontend/src/components/print/PrelevementPreview.tsx
// YasFacilite — الخطوة 3 في صفحة الطباعة: معاينة نموذج الاقتطاع + الطباعة.
//
// شريط معلومات البند (المرجع + فئة الاستقطاع + المبلغ + عدد الأقساط +
// يوم الاقتطاع + أول اقتطاع) وزر الطباعة، ثم المعاينة المصغّرة على الشاشة.
// الطباعة تتم من النسخة داخل #pf-print-portal (PrelevementPrintPortal)
// عبر window.print() — قواعد @media print تُخفي كل ما عداها.

import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { FileText, Printer } from "lucide-react";

import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Spinner,
} from "../ui";
import { useIpcQuery } from "../../hooks";
import { formatDzd } from "../../lib/format";
import { ipcErrorMessage } from "../../lib/translateError";
import {
  PrelevementForm,
  PrelevementPrintPortal,
} from "./PrelevementForm";
import type { PrelevementFormData } from "./PrelevementForm";

// ============================================================
// معاينة النموذج + زر الطباعة
// ============================================================
export function PrelevementPreview({
  contractItemId,
}: {
  contractItemId: number;
}) {
  const { t } = useTranslation();

  // جلب بيانات النموذج
  const { data, isLoading, error, refetch } = useIpcQuery(
    "print:getPrelevementData",
    { contractItemId },
    { cacheKey: `print:data:${contractItemId}` }
  );

  // عند فشل الجلب، اعرض الخطأ
  useEffect(() => {
    if (error) {
      toast.error(ipcErrorMessage(error, t));
    }
  }, [error, t]);

  // تنفيذ الطباعة: نسخة الطباعة موجودة أصلًا في #pf-print-portal،
  // وقواعد @media print تُخفي كل ما عداها.
  const handlePrint = () => {
    if (!data) return;
    window.print();
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center gap-3 py-10">
          <Spinner />
          <p className="text-sm text-[var(--text-muted)]">
            {t("print.loadingData")}
          </p>
        </CardContent>
      </Card>
    );
  }

  if (error || !data) {
    return (
      <Card>
        <CardContent>
          <EmptyState
            icon={<FileText className="h-10 w-10" />}
            title={t("print.printFailed")}
            description={error ? ipcErrorMessage(error, t) : undefined}
            action={
              <Button variant="ghost" size="sm" onClick={refetch}>
                {t("common.retry")}
              </Button>
            }
          />
        </CardContent>
      </Card>
    );
  }

  // تحويل PrelevementData → PrelevementFormData
  // ملاحظة: لا نمرّر faitLieu/faitDate — النموذج الأصلي يترك
  // "Fait à : .... Le : ...." فارغة ليُكتب بخط اليد.
  const formData: PrelevementFormData = {
    nom: data.nom,
    prenom: data.prenom,
    ccpA: data.ccpA,
    cleA: data.cleA,
    ccpB: data.ccpB,
    cleB: data.cleB,
    jourPrel: data.jourPrel,
    ddebut: data.ddebut,
    montant: data.montant,
    nbrEcheance: data.nbrEcheance,
    reference: data.reference,
    beneficiaire: data.beneficiaire,
  };

  return (
    <div className="space-y-4">
      {/* شريط المعلومات + زر الطباعة */}
      <Card>
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge color="blue" className="font-mono">
                {data.reference}
              </Badge>
              {data.categoryName && (
                <Badge color="amber">{data.categoryName}</Badge>
              )}
              <span className="text-[var(--text-muted)]">
                {t("print.amount")}: {" "}
                <strong className="tabular-nums text-[var(--text-primary)]">
                  {formatDzd(data.montant)}
                </strong>
              </span>
              <span className="text-[var(--text-muted)]">
                {t("print.nbrEcheance")}: {" "}
                <strong className="tabular-nums text-[var(--text-primary)]">
                  {data.nbrEcheance}
                </strong>
              </span>
              <span className="text-[var(--text-muted)]">
                {t("print.jourPrel")}: {" "}
                <strong className="tabular-nums text-[var(--text-primary)]">
                  {data.jourPrel}
                </strong>
              </span>
              <span className="text-[var(--text-muted)]">
                {t("print.ddebut")}: {" "}
                <strong className="tabular-nums text-[var(--text-primary)]">
                  {data.ddebut}
                </strong>
              </span>
            </div>
            <Button
              leftIcon={<Printer className="h-4 w-4" />}
              onClick={handlePrint}
            >
              {t("print.print")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* المعاينة على الشاشة (مصغّرة) — الطباعة تتم من النسخة داخل البوابة */}
      <div className="pf-screen-preview rounded-xl border border-[var(--border)] bg-white p-4">
        <PrelevementForm data={formData} />
      </div>

      {/* نسخة الطباعة (مخفية على الشاشة، تظهر وحدها عند window.print()) */}
      <PrelevementPrintPortal data={formData} />

      {/* تلميح */}
      <p className="text-xs text-[var(--text-muted)] no-print">
        {t("print.twoCopiesHint")}
      </p>
    </div>
  );
}
