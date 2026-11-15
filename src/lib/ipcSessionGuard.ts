// frontend/src/lib/ipcSessionGuard.ts
// YasFacilite — معالج مركزي لخطأ 401 (Unauthorized) من الـ backend.
//
// المشكلة التي يعالجها:
//   في وضع dev، tsc --watch يُعيد بناء main process و Electron يُعاد تحميله،
//   فيُفقد ipcSession (singleton في الذاكرة، backend/lib/auth.ts). لكن الـ renderer
//   يحتفظ بـ session في localStorage (zustand persist). فيدخل المستخدم صفحة،
//   requireAuth يرمي UnauthorizedError → كل useIpcQuery/useIpcMutation يفشل،
//   وبدون هذا الـ guard تُعرض رسالة خطأ غامضة ("خطأ في الاتصال") بدل redirect لـ /login.
//
//   كذلك في وضع الإنتاج لو انتهت الجلسة (idle > 8h) أو سُجل خروج من نافذة أخرى.
//
// الحل: عند التقاط UnauthorizedError من أي استدعاء IPC، نُسقط الجلسة المحلية
// ونوجّه لـ /login. لأن هذا يحدث خارج React tree (في hooks)، نستعمل window.location
// بدل useNavigate — أبسط ولا يحتاج Router context.

import { useAuthStore } from "../store/authStore";

// الرسالة العربية الثابتة التي يرمي بها UnauthorizedError (backend/middleware/errors.ts).
// withErrorHandling يُرجعها كما هي في IpcResult.error، و transport يلفّها في TransportError.
const UNAUTHORIZED_MARKER = "الرجاء تسجيل الدخول أولاً";

// ============================================================
// علامات الجلسة العالقة (stale session) من جهة storeId
// ============================================================
// تحدث عندما يُعاد تهيئة الـ DB (dev: حذف sqlite، أو migrations أفرغت stores)
// لكن ipcSession في الـ backend ما زالت تشير لـ storeId محذوف. الأعراض:
//   1) "المحل غير موجود." — يرميها NotFoundError في debits.service / auth.service /
//      customers.service (بعد التحقق من وجود المحل قبل insert) عند
//      select from stores where id = session.storeId.
// الحل: توجيه المستخدم لإعادة تسجيل الدخول، فيُعاد ضبط ipcSession.storeId
// من users.storeId (الذي يجب أن يشير لمحل صالح بعد إعادة التهيئة).
//
// ملاحظة: لا نلتقط "FOREIGN KEY constraint failed" العامة هنا لأنها قد تنشأ من
// FK أخرى (مثلاً customerId محذوف في عقد). عوضًا عن ذلك، الـ backend يتحقق من
// وجود المحل قبل insert ويرمي NotFoundError("المحل غير موجود.") المحدّد.
const STORE_NOT_FOUND_MARKER = "المحل غير موجود";

// flag لتفادي redirect متعدد في نفس اللحظة (عدة queries تفشل معًا)
let redirecting = false;

/**
 * هل رسالة الخطأ unauthorized؟
 */
export function isUnauthorizedMessage(message: string | null | undefined): boolean {
  if (!message) return false;
  return message.includes(UNAUTHORIZED_MARKER);
}

/**
 * هل رسالة الخطأ تدل على جلسة عالقة (storeId محذوف)؟
 */
export function isStaleStoreMessage(message: string | null | undefined): boolean {
  if (!message) return false;
  return message.includes(STORE_NOT_FOUND_MARKER);
}

/**
 * معالج 401: إذا كان الخطأ unauthorized، يُسقط الجلسة المحلية ويوجّه لـ /login.
 * يُستدعى من useIpcQuery و useIpcMutation عند التقاط أي خطأ.
 *
 * @returns true لو أُطلق redirect (المتصل يجب أن يتوقف عن معالجة الخطأ).
 */
export function handleUnauthorizedIfNeeded(
  errorMessage: string | null | undefined
): boolean {
  if (!isUnauthorizedMessage(errorMessage)) return false;
  triggerReLogin();
  return true;
}

/**
 * معالج جلسة عالقة (storeId محذوف): يُسقط الجلسة المحلية ويوجّه لـ /login.
 * يحدث عند فشل استدعاءات IPC بسبب "المحل غير موجود" أو FK constraint على storeId.
 *
 * @returns true لو أُطلق redirect.
 */
export function handleStaleStoreIfNeeded(
  errorMessage: string | null | undefined
): boolean {
  if (!isStaleStoreMessage(errorMessage)) return false;
  triggerReLogin();
  return true;
}

/**
 * منفّذ redirect المشترك: يمسح الجلسة المحلية ويوجّه لـ /login.
 * مُحصّن ضد التكرار بـ redirecting flag.
 */
function triggerReLogin(): void {
  if (redirecting) return;
  redirecting = true;

  // مسح الجلسة المحلية (zustand persist) حتى لا يُعاد توجيه المستخدم لصفحة محمية
  try {
    useAuthStore.getState().clear();
  } catch {
    // تجاهل — المهم redirect
  }

  // redirect لـ /login (window.location يعيد تحميل الصفحة + يُفرغ كل state)
  // نُرجئ redirect قليلاً حتى يكتمل مسح الجلسة في localStorage
  setTimeout(() => {
    window.location.assign("/login");
  }, 0);
}

/**
 * reset flag — للاختبارات فقط (لكي يُعاد تفعيل الـ guard بعد كل test).
 */
export function _resetUnauthorizedGuardForTests(): void {
  redirecting = false;
}
