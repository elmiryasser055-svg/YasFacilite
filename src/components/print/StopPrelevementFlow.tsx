// frontend/src/components/print/StopPrelevementFlow.tsx
// YasFacilite — توقيف الاقتطاع: منسّق الخطوتين.
//   1. StopPrelevementPicker — اختيار الزبائن (بحث + فئات + اختيار متعدد)
//   2. StopPrelevementCompose — بيانات الرسالة + الجدول + المعاينة + الطباعة
//
// الحالة نفسها تعيش في useStopPrelevement (تُستدعى في PrintPage) لتبقى
// محفوظة عند التبديل بين تبويبي الصفحة.

import { StopPrelevementPicker } from "./StopPrelevementPicker";
import { StopPrelevementCompose } from "./StopPrelevementCompose";
import type { StopPrelevementController } from "./useStopPrelevement";

export function StopPrelevementFlow({
  ctrl,
  canPrint,
}: {
  ctrl: StopPrelevementController;
  canPrint: boolean;
}) {
  return ctrl.phase === "pick" ? (
    <StopPrelevementPicker ctrl={ctrl} canPrint={canPrint} />
  ) : (
    <StopPrelevementCompose ctrl={ctrl} />
  );
}

export default StopPrelevementFlow;
