// frontend/src/components/ui/ConfirmDialog.tsx
// YasFacilite — حوار تأكيد موحّد (للحذف وعمليات الخطر).
//
// تحسينات Framer Motion:
//   - يرث حركات Modal (AnimatePresence + scaleIn + backdrop fade).
//   - الأزرار تستعمل Button (له whileTap بالفعل).
//   - أيقونة التحذير: fadeInScale خفيف عند الظهور.
//   - احترام prefers-reduced-motion.

import { useTranslation } from "react-i18next";
import { AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";
import { Modal } from "./Modal";
import { Button } from "./Button";
import {
  fadeInScale,
  usePrefersReducedMotion,
  motionOrStatic,
} from "../../lib/animations";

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
  const reduced = usePrefersReducedMotion();
  const iconV = motionOrStatic(fadeInScale, reduced);

  const iconContainerClass =
    variant === "danger"
      ? "rounded-full bg-[var(--color-danger-100)] p-2 text-[var(--color-danger-600)]"
      : variant === "warning"
      ? "rounded-full bg-[var(--color-warning-100)] p-2 text-[var(--color-warning-600)]"
      : "rounded-full bg-[var(--color-primary-100)] p-2 text-[var(--color-primary-600)]";

  return (
    <Modal
      open={open}
      onClose={onCancel}
      size="sm"
      title={title ?? t("common.confirmDelete")}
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
        <motion.div
          variants={iconV}
          initial="hidden"
          animate="show"
          className={iconContainerClass}
        >
          <AlertTriangle className="h-5 w-5" />
        </motion.div>
        <div>
          <p className="text-sm text-[var(--text-primary)]">
            {description ?? t("common.confirmDeleteDesc")}
          </p>
        </div>
      </div>
    </Modal>
  );
}
