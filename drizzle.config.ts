// drizzle.config.ts
// YasFacilite — إعداد Drizzle Kit لتوليد migrations من db/schema.ts
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./drizzle/migrations",
  dialect: "sqlite",
});
