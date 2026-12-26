// frontend/src/pages/PrintPage.tsx
// YasFacilite — صفحة طباعة نموذج DEMANDE DE PRELEVEMENT SUR COMPTE CCP (P0 #5).
//
// التدفّق: اختيار زبون → اختيار بند من عقوده → معاينة النموذج → طباعة A4 landscape.
// النموذج مُعاد بناؤه بـ HTML/CSS مطابق للنموذج الرسمي (EtatDemandePrelev1.rtf).
// انظر components/print/PrelevementForm.tsx + PrelevementForm.css.
//
// قنوات IPC:
//   - customers:search            → اختيار الزبون
//   - contracts:getByCustomer     → عقود الزبون (للاستدلال على البنود)
//   - contractItems:getByContract  → بنود العقد المختار
//   - print:getPrelevementData     → بيانات النموذج الكاملة
//
// الصلاحية: print.view (رؤية الصفحة). الطباعة نفسها لا تتطلب صلاحية إضافية
// لأن النموذج جزء من دورة العمل الأساسية.
//
// الطباعة: <PrelevementPrintPortal> يُلحق نسخة الطباعة بـ <body> داخل
// #pf-print-portal، وقواعد @media print في PrelevementForm.css تُخفي كل ما عداها
// وتضبط @page A4 landscape. لذلك يكفي استدعاء window.print() مباشرة
// (لا حاجة لـ class "print-mode" ولا لقواعد globals.css).

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import {
  Printer,
  Search,
  ArrowRight,
  ArrowLeft,
  User,
  FileText,
} from "lucide-react";

import { PageHeader } from "../components/layout/PageHeader";
import {
  Button,
  Input,
  DataTable,
  Card,
  CardContent,
  EmptyState,
  Badge,
  type Column,
} from "../components/ui";
import { useIpcQuery, useDebounce, useCan } from "../hooks";
import { formatDzd } from "../lib/format";
import { ipcErrorMessage } from "../lib/translateError";
import type { Customer, Contract, ContractItem } from "../types";
import {
  PrelevementForm,
  PrelevementPrintPortal,
} from "../components/print/PrelevementForm";
import type { PrelevementFormData } from "../components/print/PrelevementForm";

// ============================================================
// Constants
// ============================================================
const CUSTOMER_PAGE_SIZE = 10;
const CUSTOMER_SEARCH_PREFIX = "print:cust-search";
const SEARCH_DEBOUNCE_MS = 300;

// ============================================================
// الصفحة الرئيسية
// ============================================================
export function PrintPage() {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.dir() === "rtl";
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  // صلاحية الطباعة
  const canPrint = useCan("print.view");

  // الحالة المحلية
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null);
  const [selectedItem, setSelectedItem] = useState<ContractItem | null>(null);

  // ============================================================
  // الطبقة 1: بحث الزبائن واختيار أحدهم (قبل اختيار زبون)
  // ============================================================
  if (!selectedCustomer) {
    return (
      <CustomerPickerForPrint
        canPrint={canPrint}
        onSelect={(c) => {
          setSelectedCustomer(c);
          setSelectedContract(null);
          setSelectedItem(null);
        }}
      />
    );
  }

  // ============================================================
  // الطبقة 2 + 3: عقود الزبون + بنود + معاينة النموذج
  // ============================================================
  return (
    <div className="space-y-5">
      <PageHeader
        title={t("print.title")}
        description={t("print.subtitle")}
        icon={<Printer className="h-5 w-5" />}
        actions={
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<BackIcon className="h-4 w-4" />}
            onClick={() => {
              setSelectedCustomer(null);
              setSelectedContract(null);
              setSelectedItem(null);
            }}
          >
            {t("common.back")}
          </Button>
        }
      />

      {/* بطاقة معلومات الزبون */}
      <Card>
        <CardContent>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-100)] text-[var(--color-primary-700)]">
              <User className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold text-[var(--text-primary)]">
                {selectedCustomer.firstName} {selectedCustomer.lastName}
              </p>
              <p className="font-mono text-sm text-[var(--text-muted)]">
                {t("customers.ccp")}: {selectedCustomer.ccp} / {selectedCustomer.ccpKey}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Master-Detail + معاينة النموذج */}
      <PrintMasterDetail
        customer={selectedCustomer}
        selectedContract={selectedContract}
        onSelectContract={(c) => {
          setSelectedContract(c);
          setSelectedItem(null);
        }}
        selectedItem={selectedItem}
        onSelectItem={setSelectedItem}
      />
    </div>
  );
}

// ============================================================
// الطبقة 1: بحث الزبائن واختيار أحدهم
// ============================================================
function CustomerPickerForPrint({
  canPrint,
  onSelect,
}: {
  canPrint: boolean;
  onSelect: (c: Customer) => void;
}) {
  const { t } = useTranslation();
  const [searchInput, setSearchInput] = useState("");
  const { debounced: debouncedQuery } = useDebounce(searchInput, SEARCH_DEBOUNCE_MS);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery]);

  const { data, isLoading } = useIpcQuery(
    "customers:search",
    { query: debouncedQuery, page, pageSize: CUSTOMER_PAGE_SIZE },
    { cacheKey: `${CUSTOMER_SEARCH_PREFIX}:${debouncedQuery}:${page}` }
  );

  const columns: Column<Customer>[] = [
    {
      key: "name",
      header: t("customers.fullName"),
      sortValue: (c) => `${c.firstName} ${c.lastName}`,
      render: (c) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-100)] text-[var(--color-primary-700)]">
            <User className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium text-[var(--text-primary)]">
              {c.firstName} {c.lastName}
            </p>
            {c.phone && (
              <p className="text-xs text-[var(--text-muted)]">{c.phone}</p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "ccp",
      header: t("customers.ccp"),
      sortValue: (c) => c.ccp,
      render: (c) => (
        <div className="font-mono text-sm">
          <span className="text-[var(--text-primary)]">{c.ccp}</span>
          <span className="mx-1 text-[var(--text-muted)]">/</span>
          <span className="text-[var(--text-muted)]">{c.ccpKey}</span>
        </div>
      ),
    },
    {
      key: "action",
      header: "",
      render: (c) => (
        <Button
          size="sm"
          leftIcon={<Printer className="h-4 w-4" />}
          onClick={() => onSelect(c)}
          disabled={!canPrint}
        >
          {t("print.print")}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("print.title")}
        description={t("print.selectCustomer")}
        icon={<Printer className="h-5 w-5" />}
      />

      {/* بحث الزبائن */}
      <Card>
        <CardContent>
          <div className="mb-4 flex items-center gap-2">
            <Search className="h-5 w-5 text-[var(--text-muted)]" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t("customers.searchPlaceholder")}
              className="max-w-md"
            />
          </div>

          <DataTable<Customer>
            columns={columns}
            rows={data?.items ?? []}
            rowKey={(c) => c.id}
            isLoading={isLoading}
            loadingRows={CUSTOMER_PAGE_SIZE}
            emptyTitle={
              debouncedQuery ? t("customers.noResults") : t("print.noSelection")
            }
            emptyDescription={t("customers.searchHint")}
            emptyIcon={
              debouncedQuery ? (
                <Search className="h-8 w-8" />
              ) : (
                <User className="h-8 w-8" />
              )
            }
            pagination={
              data
                ? {
                    page,
                    pageSize: CUSTOMER_PAGE_SIZE,
                    total: data.total,
                    totalPages: data.totalPages,
                    onPageChange: setPage,
                  }
                : undefined
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================
// الطبقة 2 + 3: عقود الزبون + بنود العقد + معاينة النموذج
// ============================================================
function PrintMasterDetail({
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

  // 2. بنود العقد المختار
  const itemsQuery = useIpcQuery(
    "contractItems:getByContract",
    { id: selectedContract?.id ?? 0 },
    {
      enabled: !!selectedContract,
      cacheKey: `print:items:${selectedContract?.id ?? 0}`,
    }
  );

  const contracts = contractsQuery.data ?? [];
  const contractItems = itemsQuery.data ?? [];

  return (
    <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
      {/* العمود اليسار: قائمة العقود + البنود */}
      <div className="space-y-4">
        <Card>
          <CardContent>
            <p className="mb-2 text-sm font-semibold text-[var(--text-primary)]">
              {t("contracts.title")}
            </p>
            {contractsQuery.isLoading ? (
              <p className="text-sm text-[var(--text-muted)]">…</p>
            ) : contracts.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                {t("print.noItems")}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {contracts.map((c) => {
                  const isActive = selectedContract?.id === c.id;
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => onSelectContract(c)}
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm transition-colors ${
                          isActive
                            ? "border-[var(--color-primary-500)] bg-[var(--color-primary-50)] text-[var(--color-primary-700)]"
                            : "border-transparent hover:bg-[var(--bg-hover)]"
                        }`}
                      >
                        <span className="font-mono">
                          {c.year} — FP{String(c.year).slice(-2)}
                          {String(c.sequence).padStart(4, "0")}
                        </span>
                        <Badge color={c.status === "active" ? "green" : "amber"}>
                          {c.status}
                        </Badge>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {selectedContract && (
          <Card>
            <CardContent>
              <p className="mb-2 text-sm font-semibold text-[var(--text-primary)]">
                {t("print.selectItem")}
              </p>
              {itemsQuery.isLoading ? (
                <p className="text-sm text-[var(--text-muted)]">…</p>
              ) : contractItems.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  {t("print.noItems")}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {contractItems.map((item) => {
                    const isActive = selectedItem?.id === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onSelectItem(item)}
                          className={`flex w-full flex-col items-start rounded-lg border px-3 py-2 text-start transition-colors ${
                            isActive
                              ? "border-[var(--color-primary-500)] bg-[var(--color-primary-50)]"
                              : "border-transparent hover:bg-[var(--bg-hover)]"
                          }`}
                        >
                          <span className="font-mono text-xs text-[var(--text-muted)]">
                            {item.reference}
                          </span>
                          <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {item.productNameSnapshot}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                            <span>{formatDzd(item.amount)}</span>
                            <span>·</span>
                            <span>
                              {item.nbrEcheance}× {t("contracts.installments")}
                            </span>
                            <span>·</span>
                            <span>
                              {t("print.jourPrel")}: {item.jourPrel}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* العمود الأيمن: معاينة النموذج */}
      <div className="min-w-0 space-y-4">
        {selectedItem ? (
          <PrelevementPreview contractItemId={selectedItem.id} />
        ) : (
          <Card>
            <CardContent>
              <EmptyState
                icon={<Printer className="h-10 w-10" />}
                title={t("print.selectContract")}
                description={t("print.noSelection")}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

// ============================================================
// معاينة النموذج + زر الطباعة
// ============================================================
function PrelevementPreview({ contractItemId }: { contractItemId: number }) {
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
        <CardContent>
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
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <Badge color="blue" className="font-mono">
                {data.reference}
              </Badge>
              <span className="text-[var(--text-muted)]">
                {t("print.amount")}: <strong className="text-[var(--text-primary)]">{formatDzd(data.montant)}</strong>
              </span>
              <span className="text-[var(--text-muted)]">
                {t("print.nbrEcheance")}: <strong className="text-[var(--text-primary)]">{data.nbrEcheance}</strong>
              </span>
              <span className="text-[var(--text-muted)]">
                {t("print.jourPrel")}: <strong className="text-[var(--text-primary)]">{data.jourPrel}</strong>
              </span>
              <span className="text-[var(--text-muted)]">
                {t("print.ddebut")}: <strong className="text-[var(--text-primary)]">{data.ddebut}</strong>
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
  );
}

export default PrintPage;