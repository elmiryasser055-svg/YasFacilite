// frontend/src/components/print/ContractItemPicker.tsx
// YasFacilite — الخطوة 2 في صفحة الطباعة: اختيار العقد والبند.
//
// مكوّن مستقل:
//   • شريط عقود الزبون (شارات أفقية: المرجع + الحالة) — يُختار أول
//     عقد تلقائيًا عند الجلب، والشارة النشطة مميزة بلون Navy وهالة.
//   • بطاقات بنود العقد المختار: اسم الجهاز، المرجع، مبلغ القسط، عدد
//     الأقساط، يوم الاقتطاع، أول اقتطاع، وفئة البند (من قاعدة البيانات
//     أو «حساب المحل» إن لم يكن مرتبطًا بفئة).
//   • يُختار أول بند تلقائيًا عند تحميل بنود العقد — المعاينة وزر
//     الطباعة يظهران فورًا دون نقرة إضافية.
//
// الحركة (تحسين تجربة المستخدم):
//   • شارات العقود تنضغط بنعومة (whileTap) وتحمل هالة صغيرة عند نشاطها.
//   • بطاقات البنود تدخل بحركة stagger متدرجة عند كل تبديل عقد
//     (المفتاح على id العقد)، وعلامة الصح على البند النشط تدخل بحركة
//     spring بدل الظهور المفاجئ.
//   • المعاينة تتبدّل بنعومة (fade + slide صغير) عند اختيار بند آخر —
//     دون AnimatePresence عمدًا: البوابة النسخة القديمة يجب أن تُزال
//     فورًا كي لا تتداخل بوابتا الطباعة أثناء حركة الخروج.
//   • كل الحركات تحترم prefers-reduced-motion.

import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import type { Variants } from "framer-motion";
import { CheckCircle2, FileText, Layers, Printer } from "lucide-react";
import { cn } from "../../lib/cn";

import {
  Badge,
  Card,
  CardContent,
  EmptyState,
  Skeleton,
} from "../ui";
import { useIpcQuery } from "../../hooks";
import {
  motionOrStatic,
  staggerContainer,
  staggerItem,
  usePrefersReducedMotion,
} from "../../lib/animations";
import { formatDate, formatDzd } from "../../lib/format";
import type {
  CategoryResult,
  Contract,
  ContractItem,
  Customer,
} from "../../types";
import { PrelevementPreview } from "./PrelevementPreview";

// ============================================================
// حالة العقد/البند — تسمية مترجمة + لون شارة موحّد
// ============================================================
function contractStatusLabel(
  status: string,
  t: (key: string) => string
): string {
  return status === "active"
    ? t("contracts.statusActive")
    : status === "completed"
      ? t("contracts.statusCompleted")
      : t("contracts.statusCancelled");
}

function contractStatusColor(status: string): "green" | "blue" | "red" {
  return status === "active"
    ? "green"
    : status === "completed"
      ? "blue"
      : "red";
}

// ============================================================
// الخطوة 2: شريط العقود + بطاقات البنود + المعاينة
// ============================================================
export function ContractItemPicker({
  customer,
  selectedContract,
  onSelectContract,
  selectedItem,
  onSelectItem,
}: {
  customer: Customer;
  selectedContract: Contract | null;
  onSelectContract: (c: Contract) => void;
  selectedItem: ContractItem | null;
  onSelectItem: (item: ContractItem | null) => void;
}) {
  const { t } = useTranslation();
  const reduced = usePrefersReducedMotion();
  const listV = motionOrStatic(staggerContainer, reduced);
  const itemV = motionOrStatic(staggerItem, reduced);

  // 1. عقود الزبون
  const contractsQuery = useIpcQuery(
    "contracts:getByCustomer",
    { customerId: customer.id },
    { cacheKey: `print:contracts:${customer.id}` }
  );
  const contracts = contractsQuery.data ?? [];

  // 2. بنود العقد المختار
  const itemsQuery = useIpcQuery(
    "contractItems:getByContract",
    { id: selectedContract?.id ?? 0 },
    {
      enabled: !!selectedContract,
      cacheKey: `print:items:${selectedContract?.id ?? 0}`,
    }
  );
  const contractItems = itemsQuery.data ?? [];

  // 3. الفئات من قاعدة البيانات — أسماء فئات البنود (كل الفئات حتى
  //    الموقوفة: بنود قديمة قد تظل مرتبطة بها). نفس cacheKey مع
  //    CustomerPicker فلا يُجلب مرتين.
  const categoriesQuery = useIpcQuery("categories:list", null, {
    cacheKey: "print:categories",
  });
  const categoryNameById = new Map<number, string>(
    (categoriesQuery.data ?? []).map(
      (c: CategoryResult): [number, string] => [c.id, c.name]
    )
  );

  // اختيار أول عقد تلقائيًا عند جلب عقود الزبون — يظهر أول بند
  // ومعاينته فورًا (تجربة أسرع: زبون ← معاينة ← طباعة مباشرة).
  useEffect(() => {
    if (contractsQuery.isLoading || selectedContract) return;
    if (contracts.length > 0) onSelectContract(contracts[0]);
  }, [contractsQuery.isLoading, contracts, selectedContract, onSelectContract]);

  // اختيار أول بند تلقائيًا عند جلب بنود العقد (أو بعد تبديل العقد).
  useEffect(() => {
    if (!selectedContract || itemsQuery.isLoading) return;
    if (selectedItem && selectedItem.contractId === selectedContract.id) return;
    onSelectItem(contractItems.length > 0 ? contractItems[0] : null);
  }, [
    selectedContract,
    itemsQuery.isLoading,
    contractItems,
    selectedItem,
    onSelectItem,
  ]);

  return (
    <div className="space-y-4">
      {/* شريط العقود — شارات أفقية بضغطة ناعمة */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
          <FileText className="h-3.5 w-3.5" />
          {t("print.contractsOf")}:
        </span>
        {contractsQuery.isLoading ? (
          <Skeleton className="h-8 w-40 rounded-full" />
        ) : contracts.length === 0 ? (
          <span className="text-sm text-[var(--text-muted)]">
            {t("print.noContractsForCustomer")}
          </span>
        ) : (
          contracts.map((c) => {
            const isActive = selectedContract?.id === c.id;
            return (
              <motion.button
                key={c.id}
                type="button"
                onClick={() => onSelectContract(c)}
                whileTap={reduced ? undefined : { scale: 0.95 }}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-4 py-1.5 font-mono text-sm transition-[border-color,box-shadow,background-color] duration-200",
                  isActive
                    ? "border-[var(--color-primary-500)] bg-[var(--color-primary-50)] font-semibold text-[var(--color-primary-700)] shadow-[0_0_0_3px_var(--color-primary-100)]"
                    : "border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                )}
              >
                FP{String(c.year).slice(-2)}
                {String(c.sequence).padStart(4, "0")}
                <Badge
                  color={contractStatusColor(c.status)}
                  className="font-sans"
                >
                  {contractStatusLabel(c.status, t)}
                </Badge>
              </motion.button>
            );
          })
        )}
      </div>

      {/* Master-Detail: بطاقات البنود + المعاينة */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        {/* بطاقات البنود — دخول stagger عند كل تبديل عقد */}
        <Card>
          <CardContent>
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t("print.itemsOfContract")}
              </p>
              {selectedContract && contractItems.length > 0 && (
                <Badge color="blue">
                  {t("print.itemsCount", { count: contractItems.length })}
                </Badge>
              )}
            </div>

            {!selectedContract ? (
              <p className="rounded-lg bg-[var(--bg-hover)] px-3 py-6 text-center text-sm text-[var(--text-muted)]">
                {t("print.selectContractFirst")}
              </p>
            ) : itemsQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-[104px] w-full rounded-xl" />
                <Skeleton className="h-[104px] w-full rounded-xl" />
              </div>
            ) : contractItems.length === 0 ? (
              <p className="rounded-lg bg-[var(--bg-hover)] px-3 py-6 text-center text-sm text-[var(--text-muted)]">
                {t("print.noItems")}
              </p>
            ) : (
              <motion.ul
                key={selectedContract.id}
                variants={listV}
                initial="hidden"
                animate="show"
                className="space-y-2"
              >
                {contractItems.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    itemVariants={itemV}
                    categoryName={
                      item.categoryId !== null
                        ? categoryNameById.get(item.categoryId)
                        : undefined
                    }
                    active={selectedItem?.id === item.id}
                    onSelect={() => onSelectItem(item)}
                  />
                ))}
              </motion.ul>
            )}
          </CardContent>
        </Card>

        {/* المعاينة — ثابتة أثناء تمرير قائمة البنود، وتبدّل بنعومة
            عند اختيار بند آخر (بلا AnimatePresence: البوابة القديمة
            تُزال فورًا فلا تتداخل بوابتا الطباعة) */}
        <div className="min-w-0 self-start lg:sticky lg:top-4">
          <motion.div
            key={selectedItem ? `preview-${selectedItem.id}` : "preview-empty"}
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: "easeOut" }}
          >
            {selectedItem ? (
              <PrelevementPreview contractItemId={selectedItem.id} />
            ) : (
              <Card>
                <CardContent>
                  <EmptyState
                    icon={<Printer className="h-10 w-10" />}
                    title={
                      selectedContract && contractItems.length === 0
                        ? t("print.noItems")
                        : t("print.selectContract")
                    }
                    description={t("print.previewHint")}
                  />
                </CardContent>
              </Card>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// بطاقة بند — الضغط عليها يعرض معاينة النموذج
// علامة الصح على البند النشط تدخل بحركة spring بدل الظهور المفاجئ
// ============================================================
function ItemCard({
  item,
  itemVariants,
  categoryName,
  active,
  onSelect,
}: {
  item: ContractItem;
  itemVariants: Variants;
  categoryName: string | undefined;
  active: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const reduced = usePrefersReducedMotion();

  return (
    <li>
      <motion.button
        type="button"
        onClick={onSelect}
        variants={itemVariants}
        whileHover={reduced ? undefined : { y: -2 }}
        whileTap={reduced ? undefined : { scale: 0.98 }}
        className={cn(
          "w-full rounded-xl border p-3 text-start transition-[border-color,box-shadow,background-color] duration-200",
          active
            ? "border-[var(--color-primary-500)] bg-[var(--color-primary-50)] shadow-[var(--shadow-sm)]"
            : "border-[var(--border)] hover:bg-[var(--bg-hover)] hover:shadow-[var(--shadow-sm)]"
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="line-clamp-2 text-sm font-semibold text-[var(--text-primary)]">
            {item.productNameSnapshot}
          </span>
          {active && (
            <motion.span
              className="flex shrink-0"
              initial={reduced ? false : { scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{
                type: "spring",
                stiffness: 500,
                damping: 22,
              }}
            >
              <CheckCircle2 className="h-4 w-4 text-[var(--color-primary-600)]" />
            </motion.span>
          )}
        </div>

        <span className="mt-1 block font-mono text-xs text-[var(--text-muted)]">
          {item.reference}
        </span>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
          <span className="font-semibold tabular-nums text-[var(--text-primary)]">
            {formatDzd(item.amount)}
          </span>
          <span className="tabular-nums">
            {item.nbrEcheance}× {t("debits.installments")}
          </span>
          <span className="tabular-nums">
            {t("print.jourPrel")}: {item.jourPrel}
          </span>
          <span className="tabular-nums">
            {t("print.ddebut")}: {formatDate(item.ddebut)}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
              item.categoryId !== null
                ? "bg-[var(--color-primary-100)] text-[var(--color-primary-700)]"
                : "bg-[var(--bg-hover)] text-[var(--text-muted)]"
            )}
          >
            <Layers className="h-3 w-3" />
            {categoryName ?? t("print.storeAccount")}
          </span>
          <Badge color={contractStatusColor(item.status)}>
            {contractStatusLabel(item.status, t)}
          </Badge>
        </div>
      </motion.button>
    </li>
  );
}
