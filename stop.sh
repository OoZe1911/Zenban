#!/bin/sh
# Stop Zenban started by ./start.sh.
#   ./stop.sh

cd "$(dirname "$0")" || exit 1
DIR="$(pwd)"
MATCH=".*[Pp]ython[0-9.]* $DIR/run.py"   # only this copy of Zenban (see start.sh)

PID="$(pgrep -f -x "$MATCH")"
if [ -z "$PID" ]; then
    echo "Zenban is not running."
    exit 0
fi

kill $PID
# Wait up to 10 seconds for a clean stop, then force it.
for _ in 1 2 3 4 5 6 7 8 9 10; do
    pgrep -f -x "$MATCH" > /dev/null || { echo "Zenban stopped (PID $PID)."; exit 0; }
    sleep 1
done
kill -9 $PID 2>/dev/null
echo "Zenban did not stop in 10 s and was killed (PID $PID)."
