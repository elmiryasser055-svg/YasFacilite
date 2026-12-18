// src/components/ui/AppLogo.tsx
// YasFacilite — شعار التطبيق المتتبّع للثيم.
//
// نسختان لكل صيغة في public/:
//   - full : الشعار الكامل        → yasfacilite-light.png / yasfacilite-dark.png
//   - col  : الصيغة الأفقية المدمجة → yasfacilite-col-light.png / yasfacilite-col-dark.png
//
// آلية التبديل: تُرسم النسختان معًا والـ CSS يُظهر المناسبة حسب صنف "dark"
// على <html> (darkMode: "class" في tailwind.config.js):
//   - التبديل فوري بلا وميض ولا انتظار React state — يتبع الصنف المُطبَّق
//     مباشرة، حتى مع اختيار «حسب النظام».
//   - الاستيراد عبر Vite (وليس مسارًا مطلقًا /public/...): التطبيق يعمل
//     عبر file:// في الحزمة المثبتة والمسارات المطلقة تنكسر هناك،
//     بينما الاستيراد يُنتج مسارًا نسبيًا صحيحًا (نفس نمط Navbar السابق).
//   - النسخة المخفية بلا alt مع aria-hidden حتى لا يتكرر اسم التطبيق
//     لقارئ الشاشة.

import type { ImgHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

import logoFullLight from "../../../public/yasfacilite-light.png";
import logoFullDark from "../../../public/yasfacilite-dark.png";
import logoColLight from "../../../public/yasfacilite-col-light.png";
import logoColDark from "../../../public/yasfacilite-col-dark.png";

export type AppLogoVariant = "full" | "col";

const SRC: Record<AppLogoVariant, { light: string; dark: string }> = {
  full: { light: logoFullLight, dark: logoFullDark },
  col: { light: logoColLight, dark: logoColDark },
};

export interface AppLogoProps extends ImgHTMLAttributes<HTMLImageElement> {
  /** full = الشعار الكامل، col = الصيغة الأفقية المدمجة (الافتراضي) */
  variant?: AppLogoVariant;
}

export function AppLogo({
  variant = "col",
  className,
  alt = "YasFacilite",
  ...rest
}: AppLogoProps) {
  const src = SRC[variant];
  return (
    <span className="inline-flex items-center justify-center">
      {/* نسخة الوضع الفاتح — تختفي في المظلم */}
      <img
        src={src.light}
        alt={alt}
        className={cn("dark:hidden", className)}
        {...rest}
      />
      {/* نسخة الوضع المظلم — تظهر في المظلم فقط */}
      <img
        src={src.dark}
        alt=""
        aria-hidden
        className={cn("hidden dark:block", className)}
        {...rest}
      />
    </span>
  );
}
