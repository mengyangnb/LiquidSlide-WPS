#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v python3 >/dev/null || ! python3 -V >/dev/null 2>&1; then
  echo "需要 Python 3.8+，请先安装 Python 3。"; exit 1
fi
exec python3 -I ./setup_wps.py uninstall "$@"
