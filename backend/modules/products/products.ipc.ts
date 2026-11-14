// backend/modules/products/products.ipc.ts

import { ipcMain } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import * as controller from "./products.controller";

export function registerProductsIpcHandlers() {
  ipcMain.handle("products:create", (_e, input) =>
    withErrorHandling("products:create", controller.createProductController)(input)
  );
  ipcMain.handle("products:update", (_e, input) =>
    withErrorHandling("products:update", controller.updateProductController)(input)
  );
  ipcMain.handle("products:delete", (_e, input) =>
    withErrorHandling("products:delete", controller.deleteProductController)(input)
  );
  ipcMain.handle("products:search", (_e, input) =>
    withErrorHandling("products:search", controller.searchProductsController)(input)
  );
  ipcMain.handle("products:get", (_e, input) =>
    withErrorHandling("products:get", controller.getProductController)(input)
  );
}

