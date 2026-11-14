#!/usr/bin/env bash
# YasFacilite — سكربت تشغيل التطبيق (Linux/macOS)
#
# الاستخدام:
#   ./start.sh            # بناء + تشغيل (وضع الإنتاج)
#   ./start.sh --dev      # وضع التطوير (Vite + Electron معًا، hot reload)
#   ./start.sh --headless # بيئة بدون شاشة (xvfb)
#   ./start.sh --build    # بناء فقط دون تشغيل

set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

MODE="prod"
USE_XVFB=false
BUILD_ONLY=false

for arg in "$@"; do
  case "$arg" in
    --dev)      MODE="dev" ;;
    --prod)     MODE="prod" ;;
    --headless) USE_XVFB=true ;;
    --build)    BUILD_ONLY=true ;;
    *) echo "argument غير معروف: $arg" >&2 ;;
  esac
done

# التحقق من dependencies
if [ ! -d "node_modules" ]; then
  echo "→ تثبيت dependencies (مع electron-rebuild لـ better-sqlite3 + bcrypt)..."
  npm install --no-audit --no-fund
fi

# توليد migrations إن لم توجد
if [ ! -f "drizzle/migrations/0000_init.sql" ]; then
  echo "→ توليد Drizzle migrations..."
  npx drizzle-kit generate --name init 2>&1 | tail -3
fi

if [ "$BUILD_ONLY" = true ]; then
  echo "→ بناء التطبيق..."
  npm run build:electron
  npm run build:renderer
  echo "✓ البناء مكتمل: dist/ (renderer) + dist-electron/ (main+backend)"
  exit 0
fi

ELECTRON_FLAGS="--disable-gpu --no-sandbox --disable-dev-shm-usage"

if [ "$MODE" = "dev" ]; then
  echo "→ تشغيل وضع التطوير (Vite + Electron)..."
  npm run dev
else
  echo "→ بناء + تشغيل وضع الإنتاج..."
  # تأكد من وجود build
  if [ ! -f "dist/index.html" ] || [ ! -f "dist-electron/frontend/electron/main.js" ]; then
    echo "  بناء..."
    npm run build:electron
    npm run build:renderer
  fi
  RUN_CMD="electron . $ELECTRON_FLAGS"
  if [ "$USE_XVFB" = true ]; then
    if ! command -v Xvfb >/dev/null 2>&1; then
      echo "✗ Xvfb غير مثبّت. ثبّته: sudo apt install xvfb" >&2
      exit 1
    fi
    echo "→ تشغيل تحت Xvfb (headless)..."
    xvfb-run -a $RUN_CMD
  else
    exec $RUN_CMD
  fi
fi
