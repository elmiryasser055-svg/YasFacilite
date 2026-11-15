// backend/lib/operatingMode.ts
import fs from "node:fs";
import path from "node:path";

export type OperatingMode = "standalone" | "server" | "client";

let cachedConfigPath: string | null = null;
let cachedMode: OperatingMode | null = null;

export function configureOperatingMode(userDataDir: string) {
  cachedConfigPath = path.join(userDataDir, "operating-mode.json");
  cachedMode = null;
}

function getConfigPath(): string {
  return cachedConfigPath ?? path.join(process.cwd(), "logs", "operating-mode.json");
}

export function getOperatingMode(): OperatingMode {
  if (cachedMode) return cachedMode;
  try {
    const p = getConfigPath();
    if (!fs.existsSync(p)) {
      cachedMode = "standalone";
      return cachedMode;
    }
    const cfg = JSON.parse(fs.readFileSync(p, "utf-8"));
    cachedMode = (cfg.mode ?? "standalone") as OperatingMode;
    return cachedMode;
  } catch {
    cachedMode = "standalone";
    return cachedMode;
  }
}

export function setOperatingMode(mode: OperatingMode): void {
  const p = getConfigPath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(
    p,
    JSON.stringify({ mode, updatedAt: new Date().toISOString() }, null, 2),
    "utf-8"
  );
  cachedMode = mode;
}

