#!/usr/bin/env bash
# 皇家冬宫圣诞庄园 · 隔空手势本地安全服务一键启动脚本
# 使用本机端口总表（port-registry.md）预留静态预览号段 18911（被占自动顺延至 18912..18929）

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v python3 >/dev/null 2>&1; then
  echo "❌ 未检测到 python3，请先安装 Python 3（或执行 brew install python）后重试。"
  read -r -p "按回车键退出..."
  exit 1
fi

PORT=""
for candidate in $(seq 18911 18929); do
  if python3 - "$candidate" <<'PY'
import socket, sys
port = int(sys.argv[1])
s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
try:
    s.bind(("127.0.0.1", port))
except OSError:
    sys.exit(1)
finally:
    s.close()
sys.exit(0)
PY
  then
    PORT="$candidate"
    break
  fi
done

if [ -z "$PORT" ]; then
  echo "❌ 预留端口 18911–18929 均被占用，请释放其中一个端口后再试。"
  read -r -p "按回车键退出..."
  exit 1
fi

URL="http://127.0.0.1:${PORT}/index.html?gesture=1"

clear || true
echo "=========================================================="
echo "  🎄 皇家冬宫圣诞庄园 · 隔空手势控制版（离线 MediaPipe）"
echo "=========================================================="
echo ""
echo "  🌐 本地安全地址：${URL}"
echo "  📂 服务目录：${SCRIPT_DIR}"
echo ""
echo "  ✋ 手势指南："
echo "     ✋ 五指张开  → 星海散开 + 移动手掌丝滑旋转圣诞树"
echo "     ✊ 握拳      → 聚拢回圣诞树（关闭星海与照片预览）"
echo "     🤏 拇指食指捏合 → 隔空抽取 / 切换圣诞树照片贺卡"
echo "     ✌️ 比耶      → 触发玫瑰金三心星冠告白烟花"
echo "     ☝️ 单食指指天 → 放飞皇家许愿天灯"
echo "     🙌 双手张开  → 双手拉近 / 拉远平滑缩放镜头"
echo ""
echo "  💡 提示：浏览器弹出摄像头授权时请点击「允许」。"
echo "  🛑 停止服务：直接关闭本终端窗口，或在此窗口按 Ctrl + C。"
echo "=========================================================="
echo ""

SERVER_PID=""
cleanup() {
  if [ -n "${SERVER_PID}" ] && kill -0 "${SERVER_PID}" 2>/dev/null; then
    kill "${SERVER_PID}" 2>/dev/null || true
    wait "${SERVER_PID}" 2>/dev/null || true
  fi
}
trap cleanup INT TERM EXIT HUP

python3 -m http.server "${PORT}" --bind 127.0.0.1 &
SERVER_PID=$!

# 等待本地服务就绪后自动在默认浏览器打开
(
  for _ in $(seq 1 40); do
    if python3 - "$PORT" <<'PY'
import socket, sys
s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
s.settimeout(0.2)
try:
    s.connect(("127.0.0.1", int(sys.argv[1])))
    sys.exit(0)
except OSError:
    sys.exit(1)
finally:
    s.close()
PY
    then
      open "${URL}"
      exit 0
    fi
    sleep 0.12
  done
) &

wait "${SERVER_PID}"
