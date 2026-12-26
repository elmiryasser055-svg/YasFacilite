
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { Printer, FileText, X } from "lucide-react";

import { Modal, Button, EmptyState } from "../ui";
import { useIpcQuery } from "../../hooks";
import { formatDzd } from "../../lib/format";
import { ipcErrorMessage } from "../../lib/translateError";
import {
  PrelevementForm,
  PrelevementPrintPortal,
  type PrelevementFormData,
} from "./PrelevementForm";

// ============================================================
// المكوّن
// ============================================================
export interface PrelevementPrintModalProps {
  contractItemId: number;
  onClose: () => void;
}

export function PrelevementPrintModal({
  contractItemId,
  onClose,
}: PrelevementPrintModalProps) {
  const { t } = useTranslation();

  // جلب بيانات النموذج (نفس مفتاح الكاش المستعمل في PrintPage — كاش مشترك 60s)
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

  // تحويل PrelevementData → PrelevementFormData
  // ملاحظة: لا نمرّر faitLieu/faitDate — النموذج الأصلي يترك
  // "Fait à : .... Le : ...." فارغة ليُكتب بخط اليد.
  const formData: PrelevementFormData | null = data
    ? {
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
      }
    : null;

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={t("print.title")}
      description={data?.reference}
      footer={
        <>
          <Button
            variant="secondary"
            leftIcon={<X className="h-4 w-4" />}
            onClick={onClose}
          >
            {t("common.close")}
          </Button>
          <Button
            leftIcon={<Printer className="h-4 w-4" />}
            onClick={() => window.print()}
            disabled={!data}
          >
            {t("print.print")}
          </Button>
        </>
      }
    >
      {isLoading ? (
        <p className="py-10 text-center text-sm text-[var(--text-muted)]">
          {t("print.loadingData")}
        </p>
      ) : error || !data || !formData ? (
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
      ) : (
        <div className="space-y-3">
          {/* شريط المعلومات */}
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-[var(--text-muted)]">
              {t("print.amount")}:{" "}
              <strong className="text-[var(--text-primary)]">{formatDzd(data.montant)}</strong>
            </span>
            <span className="text-[var(--text-muted)]">
              {t("print.nbrEcheance")}:{" "}
              <strong className="text-[var(--text-primary)]">{data.nbrEcheance}</strong>
            </span>
            <span className="text-[var(--text-muted)]">
              {t("print.jourPrel")}:{" "}
              <strong className="text-[var(--text-primary)]">{data.jourPrel}</strong>
            </span>
            <span className="text-[var(--text-muted)]">
              {t("print.ddebut")}:{" "}
              <strong className="text-[var(--text-primary)]">{data.ddebut}</strong>
            </span>
          </div>

          {/* المعاينة على الشاشة (مصغّرة) — الطباعة تتم من النسخة داخل البوابة */}
          <div className="pf-screen-preview rounded-xl border border-[var(--border-light)] bg-white p-4">
            <PrelevementForm data={formData} />
          </div>

          {/* نسخة الطباعة (مخفية على الشاشة، تظهر وحدها عند window.print()) */}
          <PrelevementPrintPortal data={formData} />

          {/* تلميح */}
          <p className="text-xs text-[var(--text-muted)] no-print">
            {t("print.twoCopiesHint")}
          </p>
        </div>
      )}
    </Modal>
  );
}

export default PrelevementPrintModal;
