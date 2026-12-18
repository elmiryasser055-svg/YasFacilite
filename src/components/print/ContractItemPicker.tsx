// frontend/src/components/print/ContractItemPicker.tsx
// YasFacilite — الخطوة 2 في صفحة الطباعة: اختيار العقد والبند.
//
// مكوّن مستقل:
//   • شريط عقود الزبون (شارات أفقية: المرجع + الحالة) — يُختار أول
//     عقد تلقائيًا عند الجلب.
//   • بطاقات بنود العقد المختار: اسم الجهاز، المرجع، مبلغ القسط، عدد
//     الأقساط، يوم الاقتطاع، أول اقتطاع، وفئة البند (من قاعدة البيانات
//     أو «حساب المحل» إن لم يكن مرتبطًا بفئة).
//   • يُختار أول بند تلقائيًا عند تحميل بنود العقد — المعاينة وزر
//     الطباعة يظهران فورًا دون نقرة إضافية.

import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, FileText, Layers, Printer } from "lucide-react";
import { cn } from "../../lib/cn";

import {
  Badge,
  Card,
  CardContent,
  EmptyState,
  Skeleton,
} from "../../ui";
import { useIpcQuery } from "../../hooks";
import { formatDate, formatDzd } from "../../lib/format";
import type {
  CategoryResult,
  Contract,
  ContractItem,
  Customer,
} from "../../types";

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

  const statusLabel = (status: string) =>
    status === "active"
      ? t("contracts.statusActive")
      : status === "completed"
        ? t("contracts.statusCompleted")
        : t("contracts.statusCancelled");
  const statusColor = (status: string): "green" | "blue" | "red" =>
    status === "active" ? "green" : status === "completed" ? "blue" : "red";

  return (
    <div className="space-y-4">
      {/* شريط العقود — شارات أفقية */}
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
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectContract(c)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-4 py-1.5 font-mono text-sm transition-colors",
                  isActive
                    ? "border-[var(--color-primary-500)] bg-[var(--color-primary-50)] font-semibold text-[var(--color-primary-700)]"
                    : "border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                )}
              >
                FP{String(c.year).slice(-2)}
                {String(c.sequence).padStart(4, "0")}
                <Badge
                  color={statusColor(c.status)}
                  className="font-sans"
                >
                  {statusLabel(c.status)}
                </Badge>
              </button>
            );
          })
        )}
      </div>

      {/* Master-Detail: بطاقات البنود + المعاينة */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        {/* بطاقات البنود */}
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
              <ul className="space-y-2">
                {contractItems.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    categoryName={
                      item.categoryId !== null
                        ? categoryNameById.get(item.categoryId)
                        : undefined
                    }
                    active={selectedItem?.id === item.id}
                    onSelect={() => onSelectItem(item)}
                  />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* المعاينة — ثابتة أثناء تمرير قائمة البنود */}
        <div className="min-w-0 self-start lg:sticky lg:top-4">
          {selectedItem ? (
            <PrelevementPreviewHost itemId={selectedItem.id} />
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
        </div>
      </div>
    </div>
  );
}

// يفصل استدعاء المعاينة عن المُصيّر الأم حتى لا تتكرر نسخة بوابة
// الطباعة عند إعادة البناء (الطرف سينزعها عند إلغاء التركيب).
function PrelevementPreviewHost({ itemId }: { itemId: number }) {
  const { t } = useTranslation();
  void t;
  return <PrelevementPreviewLazy itemId={itemId} />;
}

// استيراد مؤجل للمعاينة — المعاينة نفسها في PrelevementPreview.tsx.
import { PrelevementPreview } from "./PrelevementPreview";
function PrelevementPreviewLazy({ itemId }: { itemId: number }) {
  return <PrelevementPreview contractItemId={itemId} />;
}

// ============================================================
// بطاقة بند — الضغط عليها يعرض معاينة النموذج
// ============================================================
function ItemCard({
  item,
  categoryName,
  active,
  onSelect,
}: {
  item: ContractItem;
  categoryName: string | undefined;
  active: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation();

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          "w-full rounded-xl border p-3 text-start transition-all",
          active
            ? "border-[var(--color-primary-500)] bg-[var(--color-primary-50)] shadow-[var(--shadow-sm)]"
            : "border-[var(--border)] hover:bg-[var(--bg-hover)]"
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="line-clamp-2 text-sm font-semibold text-[var(--text-primary)]">
            {item.productNameSnapshot}
          </span>
          {active && (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-primary-600)]" />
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
          <Badge color={statusColorItem(item.status)}>
            {statusLabelItem(item.status, t)}
          </Badge>
        </div>
      </button>
    </li>
  );
}

function statusColorItem(status: string): "green" | "blue" | "red" {
  return status === "active" ? "green" : status === "completed" ? "blue" : "red";
}

function statusLabelItem(
  status: string,
  t: (key: string) => string
): string {
  return status === "active"
    ? t("contracts.statusActive")
    : status === "completed"
      ? t("contracts.statusCompleted")
      : t("contracts.statusCancelled");
}
