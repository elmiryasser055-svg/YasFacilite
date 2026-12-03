
import {
  createCategorySchema,
  updateCategorySchema,
  categoryIdSchema,
  listCategoriesSchema,
} from "./categories.schema";
import * as categoriesService from "./categories.service";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { requirePermission } from "../../middleware/ipcAuthorize";
import { withValidation } from "../../middleware/ipcValidate";

// قائمة الفئات (الكل افتراضيًا / النشطة فقط مع activeOnly) — أي مستخدم دخيل
export const listCategories = requireAuth(
  async (input: any, session: any) => {
    const activeOnly = Boolean(
      (input as { activeOnly?: boolean } | null | undefined)?.activeOnly
    );
    return categoriesService.listCategories(session, activeOnly);
  }
);

// إنشاء فئة — صلاحية الإعدادات
export const createCategory = requireAuth(
  requirePermission(
    "settings.update",
    async (input: any, session: any) =>
      withValidation(createCategorySchema, (validInput) =>
        categoriesService.createCategory(validInput, session)
      )(input)
  )
);

// تعديل فئة — صلاحية الإعدادات
export const updateCategory = requireAuth(
  requirePermission(
    "settings.update",
    async (input: any, session: any) =>
      withValidation(updateCategorySchema, (validInput) =>
        categoriesService.updateCategory(validInput, session)
      )(input)
  )
);

// حذف فئة (ناعم) — صلاحية الإعدادات
export const deleteCategory = requireAuth(
  requirePermission(
    "settings.update",
    async (input: any, session: any) =>
      withValidation(categoryIdSchema, (validInput) =>
        categoriesService.deleteCategory(validInput.id, session)
      )(input)
  )
);

// فئة واحدة — لأي مستخدم دخيل (استخدامات مستقبلية)
export const getCategory = requireAuth(
  async (input: any, session: any) =>
    withValidation(categoryIdSchema, (validInput) =>
      categoriesService.getCategoryById(validInput.id, session)
    )(input)
);

// listCategoriesSchema مُستعمل شكليًا للتوثيق — المدخل الفعلي optional
// ونعالجه يدويًا أعلاه (activeOnly). نصدّره لمن يريد التشديد لاحقًا.
export { listCategoriesSchema };