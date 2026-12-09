#!/bin/sh
# Start Zenban in the background. It keeps running after you log out.
#   ./start.sh
# Logs: logs/zenban.log (rotated: 5 MB, 3 old files kept).
#       logs/startup.log only holds what is printed before logging starts
#       (e.g. a crash at startup); it is emptied at each start.
# Settings come from the usual environment variables (ZENBAN_PORT, ZENBAN_DB...).

cd "$(dirname "$0")" || exit 1
DIR="$(pwd)"
PYTHON="$DIR/venv/bin/python"
RUN="$DIR/run.py"
# The process is found by the path of this run.py, so another copy of Zenban
# (or another run.py) is never mistaken for this one. On macOS, Python
# re-launches itself under another name, hence "any python".
MATCH=".*[Pp]ython[0-9.]* $RUN"

if [ ! -x "$PYTHON" ]; then
    echo "No virtual environment in $DIR/venv. See the README (Setup)." >&2
    exit 1
fi

PID="$(pgrep -f -x "$MATCH")"
if [ -n "$PID" ]; then
    echo "Zenban is already running (PID $PID)."
    exit 0
fi

mkdir -p logs
ZENBAN_LOG_FILE="$DIR/logs/zenban.log" nohup "$PYTHON" "$RUN" > logs/startup.log 2>&1 < /dev/null &

sleep 2
PID="$(pgrep -f -x "$MATCH")"
if [ -z "$PID" ]; then
    echo "Zenban did not start. Last lines of logs/startup.log and logs/zenban.log:" >&2
    tail -n 20 logs/startup.log logs/zenban.log >&2 2>/dev/null
    exit 1
fi
echo "Zenban started (PID $PID) on port ${ZENBAN_PORT:-8000}. Logs: logs/zenban.log"
