// frontend/src/pages/SettingsPage.tsx
// YasFacilite — صفحة الإعدادات (F6).
// تبويبان: عام (اللغة + الثيم) + حول التطبيق (الإصدار + الناشر + وضع التشغيل).
//
// قنوات IPC:
//   - system:getMode      → وضع التشغيل (standalone في v1.0)
//   - settings:getAll     → كل الإعدادات (للعرض العام)
//   - settings:set        → حفظ إعداد (يحتاج صلاحية settings.update)
//
// ملاحظة: اللغة والثيم يتزامنان عبر useTheme + changeLanguage (system handlers)،
// لا يحتاجان settings.update لأن system:setLanguage/setTheme متاحان للجميع.

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import {
  Settings as SettingsIcon,
  Globe,
  Sun,
  Moon,
  Info,
  Server,
  Package,
  HardDrive,
  CheckCircle2,
} from "lucide-react";

import { PageHeader } from "../components/layout/PageHeader";
import {
  Card,
  CardHeader,
  CardContent,
  Button,
  Tabs,
  Badge,
} from "../components/ui";
import { useIpcQuery, useTheme } from "../hooks";
import { useUiStore } from "../store/uiStore";
import { changeLanguage } from "../i18n";
import type { Language, Theme } from "../types";

// ============================================================
// Page
// ============================================================
export function SettingsPage() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<"general" | "about">("general");

  const tabs = [
    {
      id: "general",
      label: t("settings.general"),
      icon: <SettingsIcon className="h-4 w-4" />,
      disabled: false,
      children: null as React.ReactNode,
    },
    {
      id: "about",
      label: t("settings.about"),
      icon: <Info className="h-4 w-4" />,
      disabled: false,
      children: null as React.ReactNode,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("settings.title")}
        description={t("settings.general")}
        icon={<SettingsIcon className="h-5 w-5" />}
      />

      <Tabs
        items={tabs}
        value={activeTab}
        onChange={(id) => setActiveTab(id as "general" | "about")}
      />

      {activeTab === "general" && <GeneralSettings />}

      {activeTab === "about" && <AboutSettings />}
    </div>
  );
}

// ============================================================
// الإعدادات العامة (اللغة + الثيم)
// ============================================================
function GeneralSettings() {
  const { t, i18n } = useTranslation();
  const language = useUiStore((s) => s.language);
  const { theme, change: changeTheme } = useTheme();

  async function handleLanguageChange(lang: Language) {
    if (lang === language) return;
    await changeLanguage(lang);
    toast.success(t("settings.saved"));
  }

  async function handleThemeChange(newTheme: Theme) {
    if (newTheme === theme) return;
    await changeTheme(newTheme);
    // لا نُظهر toast هنا لأن التغيير فوري ومرئي
  }

  return (
    <div className="space-y-4">
      {/* اللغة */}
      <Card>
        <CardHeader
          title={t("settings.language")}
        />
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <LanguageOption
              code="ar"
              label="العربية"
              sublabel="RTL"
              isActive={language === "ar"}
              onClick={() => handleLanguageChange("ar")}
            />
            <LanguageOption
              code="fr"
              label="Français"
              sublabel="LTR"
              isActive={language === "fr"}
              onClick={() => handleLanguageChange("fr")}
            />
          </div>
        </CardContent>
      </Card>

      {/* المظهر */}
      <Card>
        <CardHeader
          title={t("settings.theme")}
        />
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <ThemeOption
              theme="light"
              label={t("settings.light")}
              icon={<Sun className="h-5 w-5" />}
              isActive={theme === "light"}
              onClick={() => handleThemeChange("light")}
            />
            <ThemeOption
              theme="dark"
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

function LanguageOption({
  code,
  label,
  sublabel,
  isActive,
  onClick,
}: {
  code: string;
  label: string;
  sublabel: string;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "flex items-center justify-between rounded-xl border-2 p-4 text-start transition-colors " +
        (isActive
          ? "border-[var(--color-primary-500)] bg-[var(--color-primary-50)]"
          : "border-[var(--border-light)] hover:border-[var(--color-primary-300)] hover:bg-[var(--bg-hover)]")
      }
    >
      <div>
        <p className="font-semibold text-[var(--text-primary)]">{label}</p>
        <p className="text-xs text-[var(--text-muted)]">{sublabel}</p>
      </div>
      {isActive && (
        <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--color-primary-600)]" />
      )}
    </button>
  );
}

function ThemeOption({
  theme,
  label,
  icon,
  isActive,
  onClick,
}: {
  theme: Theme;
  label: string;
  icon: React.ReactNode;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "flex items-center justify-between rounded-xl border-2 p-4 text-start transition-colors " +
        (isActive
          ? "border-[var(--color-primary-500)] bg-[var(--color-primary-50)]"
          : "border-[var(--border-light)] hover:border-[var(--color-primary-300)] hover:bg-[var(--bg-hover)]")
      }
    >
      <div className="flex items-center gap-3">
        <span className={isActive ? "text-[var(--color-primary-600)]" : "text-[var(--text-muted)]"}>
          {icon}
        </span>
        <span className="font-semibold text-[var(--text-primary)]">{label}</span>
      </div>
      {isActive && (
        <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--color-primary-600)]" />
      )}
    </button>
  );
}

// ============================================================
// حول التطبيق
// ============================================================
function AboutSettings() {
  const { t } = useTranslation();

  const { data: modeData } = useIpcQuery(
    "system:getMode",
    null as never,
    { cacheKey: "settings:mode" }
  );

  return (
    <div className="space-y-4">
      {/* معلومات التطبيق */}
      <Card>
        <CardHeader
          title={t("settings.about")}
        />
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
              value="1.0.0"
            />
            <InfoRow
              icon={<Server className="h-4 w-4" />}
              label={t("settings.publisher")}
              value="YasFacilite"
            />
            <InfoRow
              icon={<HardDrive className="h-4 w-4" />}
              label={t("settings.storage")}
              value={modeData?.mode === "standalone" ? "Standalone (SQLite)" : "—"}
            />
          </div>
        </CardContent>
      </Card>

      {/* وضع التشغيل */}
      <Card>
        <CardHeader
          title={t("settings.storage")}
        />
        <CardContent>
          <div className="flex items-center justify-between rounded-xl bg-[var(--bg-hover)] p-4">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-[var(--color-primary-100)] p-2 text-[var(--color-primary-600)]">
                <Server className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {modeData?.mode === "standalone"
                    ? "Standalone"
                    : t("common.loading")}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {t("settings.storage")}
                </p>
              </div>
            </div>
            <Badge color="green">
              {modeData?.mode === "standalone" ? "v1.0" : "—"}
            </Badge>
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
  icon: React.ReactNode;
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
