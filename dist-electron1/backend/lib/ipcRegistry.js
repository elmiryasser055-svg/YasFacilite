"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.installIpcRegistry = installIpcRegistry;
exports.getHandler = getHandler;
exports.listChannels = listChannels;
exports.invokeAsHttp = invokeAsHttp;
// backend/lib/ipcRegistry.ts
const electron_1 = require("electron");
const logger_1 = require("./logger");
const registry = new Map();
let patched = false;
function installIpcRegistry() {
    if (patched)
        return;
    const originalHandle = electron_1.ipcMain.handle.bind(electron_1.ipcMain);
    const originalRemove = electron_1.ipcMain.removeHandler.bind(electron_1.ipcMain);
    electron_1.ipcMain.handle = (channel, handler) => {
        registry.set(channel, handler);
        logger_1.logger.info(`[ipcRegistry] تسجيل قناة: ${channel}`);
        return originalHandle(channel, handler);
    };
    electron_1.ipcMain.removeHandler = (channel) => {
        registry.delete(channel);
        return originalRemove(channel);
    };
    patched = true;
}
function getHandler(channel) {
    return registry.get(channel);
}
function listChannels() {
    return Array.from(registry.keys());
}
async function invokeAsHttp(channel, input) {
    const handler = registry.get(channel);
    if (!handler) {
        throw new Error(`No handler registered for channel: ${channel}`);
    }
    return handler(null, input);
}
