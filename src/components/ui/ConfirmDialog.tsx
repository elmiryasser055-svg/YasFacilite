// frontend/src/components/ui/ConfirmDialog.tsx
// YasFacilite — حوار تأكيد موحّد (للحذف وعمليات الخطر).

import { useTranslation } from "react-i18next";
import { AlertTriangle } from "lucide-react";
import { Modal } from "./Modal";
import { Button } from "./Button";

export type ConfirmVariant = "danger" | "warning" | "primary";

export interface ConfirmDialogProps {
  open: boolean;
  title?: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant = "danger",
  onConfirm,
  onCancel,
  isLoading = false,
}: ConfirmDialogProps) {
  const { t } = useTranslation();

  return (
    <Modal
      open={open}
      onClose={onCancel}
      size="sm"
      title={
        title ?? t("common.confirmDelete")
      }
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={isLoading}>
            {cancelLabel ?? t("common.cancel")}
          </Button>
          <Button
            variant={variant === "danger" ? "danger" : variant === "warning" ? "warning" : "primary"}
            onClick={onConfirm}
            isLoading={isLoading}
          >
            {confirmLabel ?? t("common.confirm")}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <div
          className={
            variant === "danger"
              ? "rounded-full bg-[var(--color-danger-100)] p-2 text-[var(--color-danger-600)]"
              : variant === "warning"
              ? "rounded-full bg-[var(--color-warning-100)] p-2 text-[var(--color-warning-600)]"
              : "rounded-full bg-[var(--color-primary-100)] p-2 text-[var(--color-primary-600)]"
          }
        >
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm text-[var(--text-primary)]">
            {description ?? t("common.confirmDeleteDesc")}
          </p>
        </div>
      </div>
    </Modal>
  );
}
