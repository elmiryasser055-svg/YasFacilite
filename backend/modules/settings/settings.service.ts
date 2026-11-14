// backend/modules/settings/settings.service.ts
import { eq } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { appSettings } from "../../../db/schema";

export async function getSetting(key: string): Promise<string> {
  const db = getDb();
  const setting = db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, key))
    .limit(1)
    .all()[0];
  return setting?.value ?? "";
}

export async function getAllSettings(): Promise<Record<string, string>> {
  const db = getDb();
  const rows = db.select().from(appSettings).all();
  const result: Record<string, string> = {};
  for (const row of rows) {
    result[row.key] = row.value;
  }
  return result;
}

export async function setSetting(
  key: string,
  value: string
): Promise<{ key: string; value: string }> {
  const db = getDb();
  db.insert(appSettings)
    .values({ key, value })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value, updatedAt: new Date().toISOString() },
    })
    .run();
  return { key, value };
}

