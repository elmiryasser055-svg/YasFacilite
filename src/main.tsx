// frontend/src/main.tsx
// YasFacilite — نقطة الدخول للـ renderer.
// يهيّئ i18next قبل أول render (Await — يضمن توفر الترجمات).

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n";              // side-effect: يسجّل i18next
import "./styles/globals.css"; // style
import App from "./App";

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Root element #root not found");

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);
