import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import {
  Settings as SettingsIcon,
  Sun,
  Moon,
  Info,
  Server,
  Package,
  HardDrive,
  CheckCircle2,
  Store as StoreIcon,
  Layers,
  SlidersHorizontal,
  Printer,
  DatabaseBackup,
  KeyRound,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  RefreshCw,
  AlertTriangle,
  FileArchive,
  XCircle,
  ShieldCheck,
} from "lucide-react";

import { PageHeader } from "../components/layout/PageHeader";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  DataTable,
  Modal,
  Tabs,
  type Column,
} from "../components/ui";
import { SyncSettings } from "../components/settings/SyncSettings";
import {
  useIpcQuery,
  useIpcMutation,
  useCan,
  invalidateIpcQueryPrefix,
  useTheme,
} from "../hooks";
import { useUiStore } from "../store/uiStore";
// جلسة المستخدم — نحدّث اسم المتجر فيها فورًا بعد الحفظ حتى يتغير
// عنوان Dashboard مباشرة (يقرأ session.storeName من authStore).
import { useAuthStore } from "../store/authStore";
import { changeLanguage } from "../i18n";
import { cn } from "../lib/cn";
import { ipcClient } from "../lib/ipcClient";
import { formatBytes, formatDateTime } from "../lib/format";
import type {
  Language,
  Theme,
  CategoryResult,
  CategoryInput,
  BackupFile,
  SessionUserResult,
} from "../types";

const APP_VERSION = "1.0.0"; // TODO: اجلبها لاحقًا من قناة system مخصصة عند توفرها

// مفاتيح الإعدادات لكل تبويب — ثوابت على مستوى الموديول (مرجع مستقر)
const STORE_KEYS = [
  "store.name",
  "store.phone",
  "store.address",
  "store.wilaya",
  "store.ccp",
  "store.ccpKey",
] as const;

const DEFAULTS_KEYS = [
  "defaults.installments",
  "defaults.reminderDays",
  "defaults.graceDays",
  "defaults.contractPrefix",
] as const;

const PRINT_KEYS = ["print.paperSize", "print.copies", "print.header"] as const;

// ============================================================
// Helpers
// ============================================================

// رسائل الخطأ: إن كانت مفتاح ترجمة معروفًا تُترجم، وإلا تُعرض كما هي
// (خدماتنا ترمي رسائل عربية حرفية — نفس سلوك BackupPage).
function translateError(err: unknown, t: ReturnType<typeof useTranslation>["t"]): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (!msg) return t("errors.unknown");
  if (
    msg.startsWith("backup.") ||
    msg.startsWith("common.") ||
    msg.startsWith("errors.") ||
    msg.startsWith("settings.") ||
    msg.startsWith("categories.") ||
    msg.startsWith("contracts.")
  ) {
    return t(msg as never) ?? msg;
  }
  return msg;
}

type SettingsMap = Record<string, string>;

// settings:getAll قد يعيد مصفوفة صفوف {key, value} أو كائنًا مباشرًا — نقبل الشكلين
function toSettingsMap(data: unknown): SettingsMap {
  const out: SettingsMap = {};
  if (!data) return out;
  if (Array.isArray(data)) {
    for (const row of data as Array<{ key?: unknown; value?: unknown }>) {
      if (row && typeof row.key === "string") {
        out[row.key] = row.value == null ? "" : String(row.value);
      }
    }
    return out;
  }
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    if (v !== undefined && v !== null && typeof v !== "object") {
      out[k] = String(v);
    }
  }
  return out;
}

// CCP جاهز للعرض: "الحساب / المفتاح" أو "الحساب" فقط
function ccpLabel(c: CategoryResult): string {
  return c.ccpKey ? `${c.ccpAccount} / ${c.ccpKey}` : c.ccpAccount;
}

// ============================================================
// عناصر واجهة مشتركة
// ============================================================
const inputClass =
  "w-full rounded-lg border border-[var(--border-light)] bg-[var(--bg-hover)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--color-primary-500)] disabled:cursor-not-allowed disabled:opacity-60";

function TextField({
  label,
  value,
  onChange,
  disabled = false,
  dir,
  placeholder,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  dir?: "ltr" | "rtl";
  placeholder?: string;
  hint?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-[var(--text-muted)]">{label}</span>
      <input
        type="text"
        value={value}
        dir={dir}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
      {hint && <span className="block text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  disabled = false,
  min,
  max,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  min?: number;
  max?: number;
  hint?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-[var(--text-muted)]">{label}</span>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
      {hint && <span className="block text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </label>
  );
}

// حقل كلمة مرور — نفس تصميم TextField مع type=password واتجاه LTR
function PasswordField({
  label,
  value,
  onChange,
  disabled = false,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-[var(--text-muted)]">{label}</span>
      <input
        type="password"
        value={value}
        dir="ltr"
        disabled={disabled}
        autoComplete="new-password"
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
      {hint && <span className="block text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </label>
  );
}

// زر خيار كبير (اللغة/الثيم/مقاس الورق) — نفس تصميم النسخة الأصلية
function OptionButton({
  label,
  sublabel,
  icon,
  isActive,
  onClick,
  disabled = false,
}: {
  label: string;
  sublabel?: string;
  icon?: ReactNode;
  isActive: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        "flex items-center justify-between rounded-xl border-2 p-4 text-start transition-colors disabled:cursor-not-allowed disabled:opacity-60 " +
        (isActive
          ? "border-[var(--color-primary-500)] bg-[var(--color-primary-50)]"
          : "border-[var(--border-light)] hover:border-[var(--color-primary-300)] hover:bg-[var(--bg-hover)]")
      }
    >
      <div className="flex items-center gap-3">
        {icon && (
          <span className={isActive ? "text-[var(--color-primary-600)]" : "text-[var(--text-muted)]"}>
            {icon}
          </span>
        )}
        <div>
          <p className="font-semibold text-[var(--text-primary)]">{label}</p>
          {sublabel && <p className="text-xs text-[var(--text-muted)]">{sublabel}</p>}
        </div>
      </div>
      {isActive && <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--color-primary-600)]" />}
    </button>
  );
}

// زر الحفظ + ملاحظة القراءة فقط لغير المصرح لهم
function SaveRow({
  disabled,
  isLoading,
  onSave,
}: {
  disabled: boolean;
  isLoading: boolean;
  onSave: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3">
      <Button onClick={onSave} disabled={disabled} isLoading={isLoading}>
        {t("settings.save")}
      </Button>
      {disabled && !isLoading && (
        <span className="text-xs text-[var(--text-muted)]">{t("settings.readonly")}</span>
      )}
    </div>
  );
}

// ============================================================
// بنية تحتية مشتركة لتبويبات الإعدادات (settings:getAll + settings:set)
// ============================================================
function useSettingsForm(keys: readonly string[]) {
  const { data } = useIpcQuery("settings:getAll", null as never, {
    cacheKey: "settings:getAll",
  });
  const [draft, setDraft] = useState<SettingsMap>({});
  const [saved, setSaved] = useState<SettingsMap>({});

  useEffect(() => {
    if (data === undefined || data === null) return;
    const all = toSettingsMap(data);
    const next: SettingsMap = {};
    for (const key of keys) next[key] = all[key] ?? "";
    setDraft(next);
    setSaved(next);
  }, [data, keys]);

  const dirty = keys.some((key) => (draft[key] ?? "") !== (saved[key] ?? ""));
  const ready = Object.keys(saved).length > 0;

  return { draft, setDraft, saved, setSaved, dirty, ready };
}

// mutation واحد مشترك — الحفظ الفعلي في كل تبويب يستدعي mutateAsync({key, value})
function useSaveSettings() {
  return useIpcMutation("settings:set", {});
}

// ============================================================
// Page
// ============================================================
type SettingsTabId =
  | "general"
  | "store"
  | "categories"
  | "defaults"
  | "print"
  | "backup"
  | "sync"
  | "license"
  | "about";

export function SettingsPage() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<SettingsTabId>("general");

  const tabs = [
    { id: "general", label: t("settings.general"), icon: <SettingsIcon className="h-4 w-4" />, disabled: false, children: null as ReactNode },
    { id: "store", label: t("settings.storeAccount"), icon: <StoreIcon className="h-4 w-4" />, disabled: false, children: null as ReactNode },
    { id: "categories", label: t("settings.categories"), icon: <Layers className="h-4 w-4" />, disabled: false, children: null as ReactNode },
    { id: "defaults", label: t("settings.defaults"), icon: <SlidersHorizontal className="h-4 w-4" />, disabled: false, children: null as ReactNode },
    { id: "print", label: t("settings.print"), icon: <Printer className="h-4 w-4" />, disabled: false, children: null as ReactNode },
    { id: "backup", label: t("backup.title"), icon: <DatabaseBackup className="h-4 w-4" />, disabled: false, children: null as ReactNode },
    // مزامنة البيانات بين جهازي المحل عبر ملف ‎.yasx (مكوّن SyncSettings)
    { id: "sync", label: t("sync.tab"), icon: <RefreshCw className="h-4 w-4" />, disabled: false, children: null as ReactNode },
    // { id: "license", label: t("settings.license"), icon: <KeyRound className="h-4 w-4" />, disabled: false, children: null as ReactNode },
    { id: "about", label: t("settings.about"), icon: <Info className="h-4 w-4" />, disabled: false, children: null as ReactNode },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("settings.title")}
        description={t("settings.subtitle")}
        icon={<SettingsIcon className="h-5 w-5" />}
      />

      <Tabs
        items={tabs}
        value={activeTab}
        onChange={(id) => setActiveTab(id as SettingsTabId)}
      />

      {activeTab === "general" && <GeneralSettings />}
      {/* تبويب واحد يجمع بيانات المتجر + الحساب (طلب المستخدم) */}
      {activeTab === "store" && (
        <div className="space-y-4">
          <StoreSettings />
          <AccountSettings />
        </div>
      )}
      {activeTab === "categories" && <CategoriesSettings />}
      {activeTab === "defaults" && <DefaultsSettings />}
      {activeTab === "print" && <PrintSettings />}
      {activeTab === "backup" && <BackupSettings />}
      {activeTab === "sync" && <SyncSettings />}
      {/* {activeTab === "license" && <LicenseSettings />} */}
      {activeTab === "about" && <AboutSettings />}
    </div>
  );
}

// ============================================================
// 1) عام — اللغة + المظهر (كما في النسخة الأصلية)
// ============================================================
function GeneralSettings() {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const setLanguage = useUiStore((s) => s.setLanguage);
  const { theme, change: changeTheme } = useTheme();

  async function handleLanguageChange(lang: Language) {
    if (lang === language) return;
    await changeLanguage(lang);
    // 🔧 تحديث uiStore (والتخزين المحلي) — بدونه يبقى language قديمًا
    //   فيمنع الشرط أعلاه تغيير اللغة مرة أخرى (العلة المُبلغ عنها:
    //   التبديل يعمل مرة واحدة ثم يتعطل).
    setLanguage(lang);
    try {
      await ipcClient.system.setLanguage({ language: lang });
    } catch {
      /* مزامنة الـ backend غير حرجة */
    }
    toast.success(t("settings.saved"));
  }

  async function handleThemeChange(newTheme: Theme) {
    if (newTheme === theme) return;
    await changeTheme(newTheme);
    // لا toast — التغيير فوري ومرئي
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title={t("settings.language")} />
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <OptionButton
              label="العربية"
              sublabel="RTL"
              isActive={language === "ar"}
              onClick={() => handleLanguageChange("ar")}
            />
            <OptionButton
              label="Français"
              sublabel="LTR"
              isActive={language === "fr"}
              onClick={() => handleLanguageChange("fr")}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title={t("settings.theme")} />
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <OptionButton
              label={t("settings.light")}
              icon={<Sun className="h-5 w-5" />}
              isActive={theme === "light"}
              onClick={() => handleThemeChange("light")}
            />
            <OptionButton
              label={t("settings.dark")}
              icon={<Moon className="h-5 w-5" />}
              isActive={theme === "dark"}
              onClick={() => handleThemeChange("dark")}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================
// 1.5) الحساب — بيانات المستخدم الحالي: تعديل الاسم الكامل
// وتغيير كلمة المرور (التحقق من الحالية في الخلفية عبر bcrypt).
// username للقراءة فقط — مفتاح الدخول ولا يتغير.
// ============================================================
function AccountSettings() {
  const { t } = useTranslation();

  // بيانات المستخدم من الجلسة — تُبطل بعد تحديث الحساب لتُعاد قراءتها
  const { data } = useIpcQuery("auth:session", null as never, {
    cacheKey: "auth:session",
  });
  const user = data as SessionUserResult | undefined;

  // اسم المستخدم والاسم الكامل — كلاهما قابل للتعديل
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  useEffect(() => {
    if (user) {
      setUsername(user.username);
      setFullName(user.fullName);
    }
  }, [user]);
  const profileDirty =
    user != null &&
    (username.trim() !== user.username ||
      fullName.trim() !== user.fullName);

  const profileMutation = useIpcMutation("auth:updateProfile", {
    onSuccess: () => {
      toast.success(t("settings.account.updated"));
      invalidateIpcQueryPrefix("auth:session");
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const passwordMutation = useIpcMutation("auth:changePassword", {
    onSuccess: () => {
      toast.success(t("settings.account.passwordUpdated"));
      setPw({ current: "", next: "", confirm: "" });
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  const pwReady =
    pw.current.length > 0 && pw.next.length >= 6 && pw.next === pw.confirm;

  async function handleProfileSave() {
    const uname = username.trim();
    const name = fullName.trim();
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(uname)) {
      toast.error(t("settings.account.usernameInvalid"));
      return;
    }
    if (name.length < 3) {
      toast.error(t("validation.minChars", { count: 3 }));
      return;
    }
    try {
      await profileMutation.mutateAsync({ username: uname, fullName: name });
    } catch {
      /* الخطأ يُعرض في onError الخاصة بالـ mutation */
    }
  }

  async function handlePasswordSave() {
    if (!pw.current) {
      toast.error(t("settings.account.currentRequired"));
      return;
    }
    if (pw.next.length < 6) {
      toast.error(t("validation.minChars", { count: 6 }));
      return;
    }
    if (pw.next !== pw.confirm) {
      toast.error(t("settings.account.passwordMismatch"));
      return;
    }
    try {
      await passwordMutation.mutateAsync({
        currentPassword: pw.current,
        newPassword: pw.next,
      });
    } catch {
      /* الخطأ يُعرض في onError الخاصة بالـ mutation */
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title={t("settings.account.profileTitle")} />
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label={t("auth.username")}
              hint={t("settings.account.usernameHint")}
              dir="ltr"
              value={username}
              onChange={setUsername}
            />
            <div>
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {t("auth.role")}
              </span>
              <div className="pt-1.5 text-sm text-[var(--text-primary)]">
                {user?.role === "cashier"
                  ? t("auth.roleCashier")
                  : user?.role === "owner"
                    ? t("auth.roleOwner")
                    : "—"}
              </div>
            </div>
          </div>
          <TextField
            label={t("auth.fullName")}
            value={fullName}
            onChange={setFullName}
          />
          <div className="flex items-center gap-3">
            <Button
              onClick={() => handleProfileSave()}
              disabled={!profileDirty || profileMutation.isLoading}
              isLoading={profileMutation.isLoading}
            >
              {t("settings.save")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title={t("settings.account.passwordTitle")} />
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <PasswordField
              label={t("settings.account.currentPassword")}
              value={pw.current}
              onChange={(v) => setPw((p) => ({ ...p, current: v }))}
            />
            <PasswordField
              label={t("settings.account.newPassword")}
              hint={t("settings.account.passwordHint")}
              value={pw.next}
              onChange={(v) => setPw((p) => ({ ...p, next: v }))}
            />
            <PasswordField
              label={t("settings.account.confirmPassword")}
              value={pw.confirm}
              onChange={(v) => setPw((p) => ({ ...p, confirm: v }))}
            />
          </div>
          <div className="flex items-center gap-3">
            <Button
              onClick={() => handlePasswordSave()}
              disabled={!pwReady || passwordMutation.isLoading}
              isLoading={passwordMutation.isLoading}
            >
              {t("settings.account.changePassword")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* تذكرني — مدى الحياة: البقاء مسجّلاً الدخول عبر إقلاعات التطبيق.
          الحالة الحقيقية عند الـ backend (ملف الجلسة المُذكَرة) — الزر
          يفعّل/يُلغي فورًا دون تسجيل خروج، والتغيير يسري من الإقلاع التالي. */}
      <RememberMeSettings />
    </div>
  );
}

// ============================================================
// 1.6) تذكرني — مدى الحياة: البقاء مسجّلاً الدخول على هذا الجهاز
// عبر إقلاعات التطبيق حتى تسجيل الخروج أو الإلغاء من هنا.
// ============================================================
function RememberMeSettings() {
  const { t } = useTranslation();
  const setRememberMePref = useAuthStore((s) => s.setRememberMe);

  // الحالة الحقيقية عند الـ backend — هل الجلسة الحالية مُذكَرة؟
  const { data } = useIpcQuery("auth:getRememberMe", null as never, {
    cacheKey: "auth:getRememberMe",
  });
  const enabled = (data as { enabled: boolean } | undefined)?.enabled ?? false;

  const rememberMutation = useIpcMutation("auth:setRememberMe", {
    onSuccess: (res) => {
      // مزامنة التفضيل المحلي — مربع «تذكرني» في صفحة الدخول يتبع الاختيار
      setRememberMePref(res.enabled);
      toast.success(
        res.enabled
          ? t("settings.account.rememberMeEnabledToast")
          : t("settings.account.rememberMeDisabledToast")
      );
      invalidateIpcQueryPrefix("auth:getRememberMe");
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  return (
    <Card>
      <CardHeader
        title={t("settings.account.rememberMeTitle")}
        description={t("settings.account.rememberMeDesc")}
      />
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-light)] bg-[var(--bg-card-solid)] p-3.5">
          {/* شارة الحالة — حركة دخول ناعمة عند التبدّل */}
          <div
            className={cn(
              "flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium transition-all duration-300",
              enabled
                ? "bg-[var(--color-success-500)]/10 text-[var(--color-success-600)]"
                : "bg-[var(--text-muted)]/10 text-[var(--text-muted)]"
            )}
          >
            {enabled ? (
              <ShieldCheck className="h-4 w-4" />
            ) : (
              <XCircle className="h-4 w-4" />
            )}
            {enabled
              ? t("settings.account.rememberMeOn")
              : t("settings.account.rememberMeOff")}
          </div>

          <Button
            variant={enabled ? "secondary" : "primary"}
            onClick={() => rememberMutation.mutate({ enabled: !enabled })}
            isLoading={rememberMutation.isLoading}
          >
            {enabled
              ? t("settings.account.rememberMeDisable")
              : t("settings.account.rememberMeEnable")}
          </Button>
        </div>
        <p className="text-xs leading-relaxed text-[var(--text-muted)]">
          {enabled
            ? t("settings.account.rememberMeHintOn")
            : t("settings.account.rememberMeHintOff")}
        </p>
      </CardContent>
    </Card>
  );
}

// ============================================================
// 2) بيانات المتجر (+ CCP الافتراضي المُستخدم في الطباعة عند غياب فئة)
// ============================================================
function StoreSettings() {
  const { t } = useTranslation();
  const canManage = useCan("settings.update");
  const save = useSaveSettings();
  const { draft, setDraft, saved, setSaved, dirty, ready } = useSettingsForm(STORE_KEYS);

  const set = (key: string, value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  async function handleSave() {
    try {
      for (const key of STORE_KEYS) {
        await save.mutateAsync({ key, value: draft[key] ?? "" });
      }
      setSaved({ ...draft });
      // إبطال كاش settings:getAll — بدونه يعيد الكاش القيم القديمة عند
      // العودة للتبويب فيبدو أن الحفظ لم يحدث (العلة المُبلغ عنها).
      invalidateIpcQueryPrefix("settings:getAll");
      // تحديث فوري لاسم المتجر في جلسة الواجهة — Dashboard والشاشات
      // الأخرى تقرأه من authStore ولا يعيدها أي استعلام. الباك-إند
      // يزامن جدول stores أيضًا فيبقى الاسم صحيحًا بعد إعادة الدخول.
      const newName = (draft["store.name"] ?? "").trim();
      if (newName) {
        useAuthStore.setState((s) =>
          s.session ? { session: { ...s.session, storeName: newName } } : {}
        );
      }
      toast.success(t("settings.saved"));
    } catch (err) {
      toast.error(translateError(err, t));
    }
  }

  return (
    <Card>
      <CardHeader title={t("settings.store")} />
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            label={t("settings.storeName")}
            value={draft["store.name"] ?? ""}
            disabled={!canManage}
            onChange={(v) => set("store.name", v)}
          />
          <TextField
            label={t("settings.storePhone")}
            dir="ltr"
            value={draft["store.phone"] ?? ""}
            disabled={!canManage}
            onChange={(v) => set("store.phone", v)}
          />
          <TextField
            label={t("settings.storeWilaya")}
            value={draft["store.wilaya"] ?? ""}
            disabled={!canManage}
            onChange={(v) => set("store.wilaya", v)}
          />
          <TextField
            label={t("settings.storeAddress")}
            value={draft["store.address"] ?? ""}
            disabled={!canManage}
            onChange={(v) => set("store.address", v)}
          />
          <TextField
            label={t("settings.storeCcp")}
            dir="ltr"
            placeholder="0012345678"
            value={draft["store.ccp"] ?? ""}
            disabled={!canManage}
            onChange={(v) => set("store.ccp", v)}
          />
          <TextField
            label={t("settings.storeCcpKey")}
            dir="ltr"
            value={draft["store.ccpKey"] ?? ""}
            disabled={!canManage}
            onChange={(v) => set("store.ccpKey", v)}
          />
        </div>
        <SaveRow
          disabled={!canManage || !dirty || !ready}
          isLoading={save.isLoading}
          onSave={() => handleSave()}
        />
      </CardContent>
    </Card>
  );
}

// ============================================================
// 3) الفئات — لكل فئة اسم وحساب CCP خاص يُوجَّه إليه وصل الاقتطاع.
//    يوم الاقتطاع (10/30) ليس للفئة — يُختار عند كل بند عقد.
//    الفئات تُسجل أيضًا في التسجيل الأولي وتُجلب في كل الواجهات
//    من قاعدة البيانات.
// ============================================================
interface CategoryFormState {
  name: string;
  ccpAccount: string;
  ccpKey: string;
  notes: string;
  isActive: boolean;
}

const EMPTY_CATEGORY_FORM: CategoryFormState = {
  name: "",
  ccpAccount: "",
  ccpKey: "",
  notes: "",
  isActive: true,
};

function CategoriesSettings() {
  const { t } = useTranslation();
  const canManage = useCan("settings.update");

  const { data, isLoading, refetch } = useIpcQuery(
    "categories:list",
    null as never,
    { cacheKey: "categories:list" }
  );
  const categories = (data ?? []) as CategoryResult[];

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryResult | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CategoryResult | null>(null);
  const [form, setForm] = useState<CategoryFormState>({ ...EMPTY_CATEGORY_FORM });

  const invalidate = () => invalidateIpcQueryPrefix("categories:list");

  const createMutation = useIpcMutation("categories:create", {
    onSuccess: () => {
      toast.success(t("settings.saved"));
      closeForm();
      invalidate();
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  const updateMutation = useIpcMutation("categories:update", {
    onSuccess: () => {
      toast.success(t("settings.saved"));
      closeForm();
      invalidate();
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  const deleteMutation = useIpcMutation("categories:delete", {
    onSuccess: () => {
      toast.success(t("settings.deleted"));
      setDeleteTarget(null);
      invalidate();
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  const submitting = createMutation.isLoading || updateMutation.isLoading;

  function openCreate() {
    setForm({ ...EMPTY_CATEGORY_FORM });
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(c: CategoryResult) {
    setForm({
      name: c.name,
      ccpAccount: c.ccpAccount,
      ccpKey: c.ccpKey === "00" ? "" : c.ccpKey ?? "",
      notes: c.notes ?? "",
      isActive: c.isActive,
    });
    setEditing(c);
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditing(null);
    setForm({ ...EMPTY_CATEGORY_FORM });
  }

  async function handleSubmit() {
    if (!canManage) return;

    const name = form.name.trim();
    const ccpAccount = form.ccpAccount.trim();

    if (!name) {
      toast.error(t("settings.category.nameRequired"));
      return;
    }
    if (!/^\d{10}$/.test(ccpAccount)) {
      toast.error(t("settings.category.ccpRequired"));
      return;
    }

    const ccpKey = form.ccpKey.trim();
    if (ccpKey && !/^\d{1,2}$/.test(ccpKey)) {
      toast.error(t("settings.category.ccpKeyHint"));
      return;
    }

    const payload: CategoryInput = {
      name,
      ccpAccount,
      ccpKey: ccpKey || undefined,
      notes: form.notes.trim() || null,
      isActive: form.isActive,
    };

    try {
      if (editing) await updateMutation.mutateAsync({ id: editing.id, patch: payload });
      else await createMutation.mutateAsync(payload);
    } catch {
      /* الخطأ يُعرض في onError الخاصة بالـ mutation */
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync({ id: deleteTarget.id });
    } catch {
      /* الخطأ يُعرض في onError — مثلًا: الفئة مرتبطة بعقود */
    }
  }

  const columns: Column<CategoryResult>[] = [
    {
      key: "name",
      header: t("settings.category.name"),
      sortValue: (c) => c.name,
      render: (c) => (
        <div className="flex items-center gap-2.5">
          <Layers className="h-4 w-4 shrink-0 text-[var(--color-primary-500)]" />
          <span className="font-semibold text-[var(--text-primary)]">{c.name}</span>
        </div>
      ),
    },
    {
      key: "ccp",
      header: t("settings.category.ccpAccount"),
      render: (c) => (
        <span className="font-mono text-sm text-[var(--text-secondary)]" dir="ltr">
          {ccpLabel(c)}
        </span>
      ),
    },
    {
      key: "status",
      header: t("settings.category.active"),
      render: (c) =>
        c.isActive ? (
          <Badge color="green">{t("settings.category.active")}</Badge>
        ) : (
          <span className="text-xs text-[var(--text-muted)]">
            {t("settings.category.inactive")}
          </span>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* شريط الأدوات */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => refetch()}
            isLoading={isLoading}
          >
            {t("common.refresh")}
          </Button>
          {canManage && (
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              {t("settings.category.add")}
            </Button>
          )}
        </div>
      </div>

      {/* نموذج الإضافة/التعديل */}
      {formOpen && (
        <Card>
          <CardHeader
            title={editing ? t("settings.category.edit") : t("settings.category.add")}
          />
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField
                label={t("settings.category.name")}
                placeholder={t("settings.category.namePlaceholder")}
                value={form.name}
                onChange={(v) => setForm((f) => ({ ...f, name: v }))}
              />
              <TextField
                label={t("settings.category.ccpAccount")}
                placeholder={t("settings.category.ccpPlaceholder")}
                dir="ltr"
                value={form.ccpAccount}
                onChange={(v) => setForm((f) => ({ ...f, ccpAccount: v }))}
              />
              <TextField
                label={t("settings.category.ccpKey")}
                dir="ltr"
                value={form.ccpKey}
                onChange={(v) => setForm((f) => ({ ...f, ccpKey: v }))}
              />
            </div>
            <TextField
              label={t("settings.category.notes")}
              value={form.notes}
              onChange={(v) => setForm((f) => ({ ...f, notes: v }))}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, isActive: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[var(--color-primary-600)]"
                />
                {t("settings.category.active")}
              </label>
              <div className="flex items-center gap-2">
                <Button
                  onClick={() => handleSubmit()}
                  isLoading={submitting}
                  disabled={submitting}
                >
                  {editing ? t("settings.save") : t("settings.category.add")}
                </Button>
                <Button variant="secondary" onClick={closeForm}>
                  {t("common.cancel")}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* جدول الفئات */}
      <DataTable<CategoryResult>
        columns={columns}
        rows={categories}
        rowKey={(c) => String(c.id)}
        isLoading={isLoading}
        loadingRows={4}
        emptyTitle={t("settings.category.empty")}
        emptyDescription={t("settings.category.add")}
        emptyIcon={<Layers className="h-8 w-8" />}
        rowActions={(c) =>
          canManage ? (
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Pencil className="h-3.5 w-3.5" />}
                onClick={() => openEdit(c)}
              >
                {t("settings.edit")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => setDeleteTarget(c)}
              >
                {t("settings.delete")}
              </Button>
            </div>
          ) : null
        }
      />

      {/* تأكيد الحذف */}
      {deleteTarget && (
        <Modal
          open
          onClose={() => setDeleteTarget(null)}
          size="sm"
          title={t("settings.delete")}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setDeleteTarget(null)}
                disabled={deleteMutation.isLoading}
              >
                {t("common.cancel")}
              </Button>
              <Button
                variant="danger"
                onClick={() => handleDeleteConfirm()}
                isLoading={deleteMutation.isLoading}
                disabled={deleteMutation.isLoading}
              >
                {t("settings.delete")}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-[var(--color-danger-100)] p-2 text-[var(--color-danger-600)]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {t("settings.category.deleteConfirm")}
                </p>
                <div className="rounded-lg bg-[var(--bg-hover)] p-2 text-sm text-[var(--text-secondary)]">
                  {deleteTarget.name}
                </div>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ============================================================
// 4) الافتراضيات
// ============================================================
function DefaultsSettings() {
  const { t } = useTranslation();
  const canManage = useCan("settings.update");
  const save = useSaveSettings();
  const { draft, setDraft, saved, setSaved, dirty, ready } = useSettingsForm(DEFAULTS_KEYS);

  const set = (key: string, value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  async function handleSave() {
    try {
      for (const key of DEFAULTS_KEYS) {
        await save.mutateAsync({ key, value: draft[key] ?? "" });
      }
      setSaved({ ...draft });
      // إبطال كاش settings:getAll — بدونه يعيد الكاش القيم القديمة عند
      // العودة للتبويب فيبدو أن الحفظ لم يحدث (العلة المُبلغ عنها).
      invalidateIpcQueryPrefix("settings:getAll");
      toast.success(t("settings.saved"));
    } catch (err) {
      toast.error(translateError(err, t));
    }
  }

  return (
    <Card>
      <CardHeader title={t("settings.defaults")} />
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <NumberField
            label={t("settings.defInstallments")}
            hint={t("settings.defInstallmentsHint")}
            min={1}
            value={draft["defaults.installments"] ?? ""}
            disabled={!canManage}
            onChange={(v) => set("defaults.installments", v)}
          />
          <NumberField
            label={t("settings.reminderDays")}
            min={0}
            value={draft["defaults.reminderDays"] ?? ""}
            disabled={!canManage}
            onChange={(v) => set("defaults.reminderDays", v)}
          />
          <NumberField
            label={t("settings.graceDays")}
            min={0}
            value={draft["defaults.graceDays"] ?? ""}
            disabled={!canManage}
            onChange={(v) => set("defaults.graceDays", v)}
          />
          <TextField
            label={t("settings.contractPrefix")}
            value={draft["defaults.contractPrefix"] ?? ""}
            disabled={!canManage}
            onChange={(v) => set("defaults.contractPrefix", v)}
          />
        </div>
        <SaveRow
          disabled={!canManage || !dirty || !ready}
          isLoading={save.isLoading}
          onSave={() => handleSave()}
        />
      </CardContent>
    </Card>
  );
}

// ============================================================
// 5) الطباعة
// ============================================================
function PrintSettings() {
  const { t } = useTranslation();
  const canManage = useCan("settings.update");
  const save = useSaveSettings();
  const { draft, setDraft, saved, setSaved, dirty, ready } = useSettingsForm(PRINT_KEYS);

  const set = (key: string, value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  async function handleSave() {
    try {
      for (const key of PRINT_KEYS) {
        await save.mutateAsync({ key, value: draft[key] ?? "" });
      }
      setSaved({ ...draft });
      // إبطال كاش settings:getAll — بدونه يعيد الكاش القيم القديمة عند
      // العودة للتبويب فيبدو أن الحفظ لم يحدث (العلة المُبلغ عنها).
      invalidateIpcQueryPrefix("settings:getAll");
      toast.success(t("settings.saved"));
    } catch (err) {
      toast.error(translateError(err, t));
    }
  }

  const paperSize = draft["print.paperSize"] || "A4";

  return (
    <Card>
      <CardHeader title={t("settings.print")} />
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {t("settings.paperSize")}
          </span>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <OptionButton
              label={t("settings.paperA4")}
              isActive={paperSize === "A4"}
              disabled={!canManage}
              onClick={() => set("print.paperSize", "A4")}
            />
            <OptionButton
              label={t("settings.paperA5")}
              isActive={paperSize === "A5"}
              disabled={!canManage}
              onClick={() => set("print.paperSize", "A5")}
            />
            <OptionButton
              label={t("settings.paper80")}
              isActive={paperSize === "80mm"}
              disabled={!canManage}
              onClick={() => set("print.paperSize", "80mm")}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <NumberField
            label={t("settings.copies")}
            min={1}
            max={5}
            value={draft["print.copies"] ?? ""}
            disabled={!canManage}
            onChange={(v) => set("print.copies", v)}
          />
          <TextField
            label={t("settings.printHeader")}
            value={draft["print.header"] ?? ""}
            disabled={!canManage}
            onChange={(v) => set("print.header", v)}
          />
        </div>
        <p className="text-[11px] text-[var(--text-muted)]">
          {t("settings.printHeaderHint")}
        </p>
        <SaveRow
          disabled={!canManage || !dirty || !ready}
          isLoading={save.isLoading}
          onSave={() => handleSave()}
        />
      </CardContent>
    </Card>
  );
}

// ============================================================
// 6) النسخ الاحتياطي — نفس قنوات BackupPage + جدولة تلقائية
// ============================================================
function BackupSettings() {
  const { t } = useTranslation();
  const canExport = useCan("backup.export");
  const canImport = useCan("backup.import");
  const canManage = useCan("settings.update");

  const { data, isLoading, refetch } = useIpcQuery(
    "backups:list",
    null as never,
    { cacheKey: "backups:list" }
  );
  const backups = (data ?? []) as BackupFile[];

  const createMutation = useIpcMutation("backup:create", {
    onSuccess: () => {
      toast.success(t("backup.created"));
      invalidateIpcQueryPrefix("backups:list");
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  const [restoreTarget, setRestoreTarget] = useState<BackupFile | null>(null);
  const [restartAlert, setRestartAlert] = useState(false);

  const restoreMutation = useIpcMutation("backup:restore", {
    onSuccess: () => {
      toast.success(t("backup.restored"));
      setRestoreTarget(null);
      setRestartAlert(true);
      invalidateIpcQueryPrefix("backups:list");
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // الجدولة التلقائية — تُحفظ فورًا عند الاختيار (settings:set)
  const { data: settingsData } = useIpcQuery("settings:getAll", null as never, {
    cacheKey: "settings:getAll",
  });
  const schedule = toSettingsMap(settingsData)["backup.schedule"] || "off";
  const saveSetting = useSaveSettings();

  async function handleSchedule(value: string) {
    if (!canManage || value === schedule) return;
    try {
      await saveSetting.mutateAsync({ key: "backup.schedule", value });
      invalidateIpcQueryPrefix("settings:getAll");
      toast.success(t("settings.saved"));
    } catch (err) {
      toast.error(translateError(err, t));
    }
  }

  const schedules = [
    { value: "off", label: t("settings.scheduleOff") },
    { value: "daily", label: t("settings.scheduleDaily") },
    { value: "weekly", label: t("settings.scheduleWeekly") },
  ];

  const columns: Column<BackupFile>[] = [
    {
      key: "name",
      header: t("backup.fileName"),
      sortValue: (b) => b.name,
      render: (b) => (
        <div className="flex items-center gap-2.5">
          <FileArchive className="h-5 w-5 shrink-0 text-[var(--color-primary-500)]" />
          <span className="font-mono text-sm font-medium text-[var(--text-primary)]">
            {b.name}
          </span>
        </div>
      ),
    },
    {
      key: "size",
      header: t("backup.fileSize"),
      sortValue: (b) => b.size,
      align: "end",
      render: (b) => <Badge color="blue">{formatBytes(b.size)}</Badge>,
    },
    {
      key: "date",
      header: t("backup.fileDate"),
      sortValue: (b) => b.date,
      render: (b) => (
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {formatDateTime(b.date)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title={t("backup.title")} />
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[var(--text-secondary)]">
              {backups.length} {t("backup.title")}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={() => refetch()}
                isLoading={isLoading}
              >
                {t("common.refresh")}
              </Button>
              {canExport && (
                <Button
                  leftIcon={<DatabaseBackup className="h-4 w-4" />}
                  onClick={() => createMutation.mutateAsync(null as never)}
                  isLoading={createMutation.isLoading}
                  disabled={createMutation.isLoading}
                >
                  {t("backup.create")}
                </Button>
              )}
            </div>
          </div>

          {!canImport && (
            <p className="text-xs text-[var(--text-muted)]">{t("common.noPermission")}</p>
          )}

          <div className="space-y-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {t("settings.backupSchedule")}
            </span>
            <div className="flex flex-wrap gap-2">
              {schedules.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  disabled={!canManage}
                  onClick={() => handleSchedule(s.value)}
                  className={
                    "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 " +
                    (schedule === s.value
                      ? "bg-[var(--color-primary-600)] text-white"
                      : "border border-[var(--border-light)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]")
                  }
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* جدول النسخ */}
      <DataTable<BackupFile>
        columns={columns}
        rows={backups}
        rowKey={(b) => b.path}
        isLoading={isLoading}
        loadingRows={4}
        emptyTitle={t("backup.noBackups")}
        emptyDescription={t("backup.create")}
        emptyIcon={<DatabaseBackup className="h-8 w-8" />}
        rowActions={(b) =>
          canImport ? (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => setRestoreTarget(b)}
              disabled={restoreMutation.isLoading}
            >
              {t("backup.restore")}
            </Button>
          ) : null
        }
      />

      {/* تأكيد الاستعادة */}
      {restoreTarget && (
        <Modal
          open
          onClose={() => setRestoreTarget(null)}
          size="sm"
          title={t("backup.restore")}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setRestoreTarget(null)}
                disabled={restoreMutation.isLoading}
              >
                {t("common.cancel")}
              </Button>
              <Button
                variant="danger"
                onClick={() =>
                  restoreMutation.mutateAsync({
                    backupPath: restoreTarget.path,
                  })
                }
                isLoading={restoreMutation.isLoading}
                disabled={restoreMutation.isLoading}
              >
                {t("backup.restore")}
              </Button>
            </>
          }
        >
          <div className="flex items-start gap-3">
            <div className="rounded-full bg-[var(--color-danger-100)] p-2 text-[var(--color-danger-600)]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {t("backup.confirmRestore")}
              </p>
              <div className="rounded-lg bg-[var(--bg-hover)] p-2 font-mono text-xs text-[var(--text-secondary)]">
                {restoreTarget.name}
              </div>
              <p className="text-xs text-[var(--color-warning-600)]">
                {t("backup.restartRequired")}
              </p>
            </div>
          </div>
        </Modal>
      )}

      {/* تنبيه إعادة التشغيل بعد الاستعادة */}
      {restartAlert && (
        <Modal
          open
          onClose={() => setRestartAlert(false)}
          size="sm"
          title={t("backup.restored")}
          footer={
            <Button onClick={() => setRestartAlert(false)}>
              {t("common.close")}
            </Button>
          }
        >
          <div className="flex items-start gap-3">
            <div className="rounded-full bg-[var(--color-success-100)] p-2 text-[var(--color-success-600)]">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {t("backup.restored")}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {t("backup.restartRequired")}
              </p>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ============================================================
// 7) الترخيص — عرض فقط (القناة: license:status)
// ============================================================
type LicenseInfo = {
  status?: string;
  key?: string | null;
  licenseKey?: string | null;
  expiresAt?: string | null;
  expires?: string | null;
};

function LicenseSettings() {
  const { t } = useTranslation();
  const { data, isLoading } = useIpcQuery("license:status", null as never, {
    cacheKey: "license:status",
  });
  const info = (data ?? null) as LicenseInfo | null;

  const status = String(info?.status ?? "").toLowerCase();
  const isActive =
    status.includes("activ") || status.includes("valid") || status === "ok";
  const isExpired = status.includes("expire");
  const statusLabel = isActive
    ? t("settings.licenseActive")
    : isExpired
      ? t("settings.licenseExpired")
      : status
        ? status
        : t("settings.licenseInactive");

  const licenseKeyText = info?.licenseKey ?? info?.key ?? "";
  const rawExpiry = info?.expiresAt ?? info?.expires ?? null;
  const expiryDate = rawExpiry ? new Date(rawExpiry) : null;
  const expiresText =
    expiryDate && !Number.isNaN(expiryDate.getTime())
      ? expiryDate.toLocaleDateString()
      : "";

  return (
    <Card>
      <CardHeader title={t("settings.license")} />
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-[var(--text-muted)]">{t("common.loading")}</p>
        ) : !info ? (
          <div className="flex items-start gap-3">
            <KeyRound className="h-5 w-5 shrink-0 text-[var(--text-muted)]" />
            <p className="text-sm text-[var(--text-secondary)]">
              {t("settings.licenseUnavailable")}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl bg-[var(--bg-hover)] p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-[var(--color-primary-100)] p-2 text-[var(--color-primary-600)]">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {t("settings.licenseStatus")}
                  </p>
                  {licenseKeyText && (
                    <p className="font-mono text-xs text-[var(--text-muted)]" dir="ltr">
                      {licenseKeyText}
                    </p>
                  )}
                </div>
              </div>
              {isActive ? (
                <Badge color="green">{statusLabel}</Badge>
              ) : (
                <span
                  className={
                    "text-sm font-semibold " +
                    (isExpired ? "text-red-600" : "text-[var(--text-muted)]")
                  }
                >
                  {statusLabel}
                </span>
              )}
            </div>
            {expiresText && (
              <div className="flex items-center gap-3 rounded-lg bg-[var(--bg-hover)] p-3">
                <Info className="h-4 w-4 text-[var(--text-muted)]" />
                <div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t("settings.licenseExpires")}
                  </p>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {expiresText}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================
// 8) حول التطبيق
// ============================================================
function AboutSettings() {
  const { t } = useTranslation();
  const { data: modeData } = useIpcQuery("system:getMode", null as never, {
    cacheKey: "settings:mode",
  });
  const mode = (modeData as { mode?: string } | null | undefined)?.mode;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title={t("settings.about")} />
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <InfoRow
              icon={<Package className="h-4 w-4" />}
              label={t("common.appName")}
              value="YasFacilite"
            />
            <InfoRow
              icon={<Info className="h-4 w-4" />}
              label={t("settings.version")}
              value={APP_VERSION}
            />
            <InfoRow
              icon={<Server className="h-4 w-4" />}
              label={t("settings.publisher")}
              value="YasFacilite"
            />
            <InfoRow
              icon={<HardDrive className="h-4 w-4" />}
              label={t("settings.storage")}
              value={mode === "standalone" ? "Standalone (SQLite)" : mode || "—"}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title={t("settings.runtimeMode")} />
        <CardContent>
          <div className="flex items-center justify-between rounded-xl bg-[var(--bg-hover)] p-4">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-[var(--color-primary-100)] p-2 text-[var(--color-primary-600)]">
                <Server className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {mode || t("common.loading")}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {t("settings.storage")}
                </p>
              </div>
            </div>
            <Badge color="green">{mode === "standalone" ? "v1.0" : "—"}</Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-[var(--bg-hover)] p-3">
      <div className="text-[var(--text-muted)]">{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs text-[var(--text-muted)]">{label}</p>
        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
          {value}
        </p>
      </div>
    </div>
  );
}
