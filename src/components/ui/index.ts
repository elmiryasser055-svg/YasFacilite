// frontend/src/components/ui/index.ts
// إعادة تصدير كل مكوّنات UI من نقطة واحدة.

export { Button } from "./Button";
export type { ButtonProps, ButtonVariant, ButtonSize } from "./Button";

export { Input } from "./Input";
export type { InputProps } from "./Input";

export { Textarea } from "./Textarea";
export type { TextareaProps } from "./Textarea";

export { Label } from "./Label";
export type { LabelProps } from "./Label";

export { FieldError } from "./FieldError";
export type { FieldErrorProps } from "./FieldError";

export { Select } from "./Select";
export type { SelectProps, SelectOption } from "./Select";

export { Badge } from "./Badge";
export type { BadgeProps, BadgeColor } from "./Badge";

export { Card, CardHeader, CardContent } from "./Card";
export type { CardProps } from "./Card";

export { Spinner } from "./Spinner";
export type { SpinnerProps } from "./Spinner";

export { EmptyState } from "./EmptyState";
export type { EmptyStateProps } from "./EmptyState";

export { Skeleton, SkeletonRow } from "./Skeleton";
export type { SkeletonProps } from "./Skeleton";

export { Modal } from "./Modal";
export type { ModalProps, ModalSize } from "./Modal";

export { ConfirmDialog } from "./ConfirmDialog";
export type { ConfirmDialogProps, ConfirmVariant } from "./ConfirmDialog";

export { Tabs, Tab } from "./Tabs";
export type { TabsProps, TabItem } from "./Tabs";

export { DataTable } from "./DataTable";
export type { DataTableProps, Column } from "./DataTable";

export { Pagination } from "./Pagination";
export type { PaginationProps } from "./Pagination";

export { DatePicker } from "./DatePicker";
export type { DatePickerProps } from "./DatePicker";

export { StatCard } from "./StatCard";
export type { StatCardProps } from "./StatCard";

// شاشة التحميل العصرية عند التنقل بين الصفحات (fallback لـ Suspense)
export { PageLoader } from "./PageLoader";

export { ToastContainer } from "./Toast";
