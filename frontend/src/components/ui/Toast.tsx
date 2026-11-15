// frontend/src/components/ui/Toast.tsx
// YasFacilite — Toast manager عبر react-hot-toast.
// Toaster يُركّب مرة واحدة في App. لإرسال toast: import { toast } from "react-hot-toast".
// نُصدّر فقط Toaster مع theme موحّد ليصبح شكل التوست متناسقًا مع باقي الواجهة.

import { Toaster } from "react-hot-toast";
import { useUiStore } from "../../store/uiStore";

export function ToastContainer() {
  const theme = useUiStore((s) => s.theme);
  return (
    <Toaster
      position="top-center"
      reverseOrder={false}
      toastOptions={{
        duration: 4000,
        style: {
          borderRadius: "12px",
          background: theme === "dark" ? "rgba(182,223,237,0.10)" : "rgba(255,255,255,0.85)",
          color: "var(--text-primary)",
          border: "1px solid var(--glass-border)",
          backdropFilter: "blur(16px) saturate(160%)",
          boxShadow: "var(--shadow-lg)",
          fontSize: "14px",
          padding: "12px 16px",
        },
        success: {
          iconTheme: {
            primary: "var(--color-success-600)",
            secondary: "white",
          },
        },
        error: {
          iconTheme: {
            primary: "var(--color-danger-600)",
            secondary: "white",
          },
          duration: 6000,
        },
      }}
    />
  );
}
