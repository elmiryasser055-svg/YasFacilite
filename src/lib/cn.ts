// frontend/src/lib/cn.ts
// YasFacilite — Helper لدمج classNames.
// لا نريد dependency على clsx/tailwind-merge للحفاظ على الـ bundle خفيفًا.
// يدعم: strings, false/null/undefined, plain objects {className: bool}.

export type ClassValue =
  | string
  | number
  | null
  | false
  | undefined
  | Record<string, boolean | null | undefined>
  | ClassValue[];

export function cn(...values: ClassValue[]): string {
  const out: string[] = [];

  const visit = (v: ClassValue) => {
    if (!v) return;
    if (typeof v === "string" || typeof v === "number") {
      out.push(String(v));
      return;
    }
    if (Array.isArray(v)) {
      v.forEach(visit);
      return;
    }
    if (typeof v === "object") {
      for (const [k, on] of Object.entries(v)) {
        if (on) out.push(k);
      }
    }
  };

  values.forEach(visit);
  return out.join(" ");
}
