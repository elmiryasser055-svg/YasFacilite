
import { useTranslation } from "react-i18next";
import { Menu } from "lucide-react";
import { motion } from "framer-motion";
import { useUiStore } from "../../store/uiStore";
import {
  fadeInDown,
  usePrefersReducedMotion,
  motionOrStatic,
} from "../../lib/animations";
import Logo from "../../../public/yasfacilite-col.png";

export function Header() {
  const { t } = useTranslation();
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const reduced = usePrefersReducedMotion();
  const variants = motionOrStatic(fadeInDown, reduced);

  return (
    <motion.header
      variants={variants}
      initial="hidden"
      animate="show"
      className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-[var(--glass-border)] px-4 yc-glass lg:hidden"
    >
      <motion.button
        type="button"
        onClick={toggleSidebar}
        whileTap={{ scale: 0.9 }}
        whileHover={{ backgroundColor: "var(--bg-hover)" }}
        className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
        aria-label={t("layout.openSidebar")}
      >
        <Menu className="h-5 w-5" />
      </motion.button>
      <img src={Logo} alt="YasFacilite" className="h-8 w-auto" />
    </motion.header>
  );
}