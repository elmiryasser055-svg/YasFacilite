// backend/modules/products/products.controller.ts

import { withValidation } from "../../middleware/ipcValidate";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { requirePermission } from "../../middleware/ipcAuthorize";
import {
  createProductSchema,
  updateProductSchema,
  productIdSchema,
  searchProductsSchema,
} from "./products.schema";
import * as productsService from "./products.service";

export const createProductController = requireAuth(
  requirePermission("products.create", async (input, session) =>
    withValidation(createProductSchema, (validInput) =>
      productsService.createProduct(validInput, session)
    )(input)
  )
);

export const updateProductController = requireAuth(
  requirePermission("products.update", async (input, session) =>
    withValidation(updateProductSchema, (validInput) =>
      productsService.updateProduct(validInput, session)
    )(input)
  )
);

export const deleteProductController = requireAuth(
  requirePermission("products.delete", async (input, session) =>
    withValidation(productIdSchema, (validInput) =>
      productsService.deleteProduct(validInput.id, session)
    )(input)
  )
);

export const searchProductsController = requireAuth(async (input, session) =>
  withValidation(searchProductsSchema, (validInput) =>
    productsService.searchProducts(validInput, session)
  )(input)
);

export const getProductController = requireAuth(async (input, session) =>
  withValidation(productIdSchema, (validInput) =>
    productsService.getProductById(validInput.id, session)
  )(input)
);

