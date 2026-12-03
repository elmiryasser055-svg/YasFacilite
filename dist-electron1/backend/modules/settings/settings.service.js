"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSetting = getSetting;
exports.getAllSettings = getAllSettings;
exports.setSetting = setSetting;
// backend/modules/settings/settings.service.ts
const drizzle_orm_1 = require("drizzle-orm");
const db_1 = require("../../lib/db");
const schema_1 = require("../../../db/schema");
async function getSetting(key) {
    const db = (0, db_1.getDb)();
    const setting = db
        .select()
        .from(schema_1.appSettings)
        .where((0, drizzle_orm_1.eq)(schema_1.appSettings.key, key))
        .limit(1)
        .all()[0];
    return setting?.value ?? "";
}
async function getAllSettings() {
    const db = (0, db_1.getDb)();
    const rows = db.select().from(schema_1.appSettings).all();
    const result = {};
    for (const row of rows) {
        result[row.key] = row.value;
    }
    return result;
}
async function setSetting(key, value) {
    const db = (0, db_1.getDb)();
    db.insert(schema_1.appSettings)
        .values({ key, value })
        .onConflictDoUpdate({
        target: schema_1.appSettings.key,
        set: { value, updatedAt: new Date().toISOString() },
    })
        .run();
    return { key, value };
}
