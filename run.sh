#!/usr/bin/env bash
# Start SysPet: the dashboard, Senses, Brain and Guard Dog.
#
# Run:   bash run.sh        (Linux or WSL)
# Open:  http://localhost:8080
# Stop:  Ctrl+C

cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1
PORT=8080

SERVICES=(senses/logger.sh brain/brain.sh guard/guard_dog.sh)
declare -A PIDS

port_in_use() { (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; }

stop_all() {
    trap - INT TERM
    echo; echo "Stopping SysPet..."
    kill "${PIDS[@]}" "$WEB_PID" 2>/dev/null
    wait 2>/dev/null
    exit 0
}

if port_in_use; then
    echo "Port $PORT is already in use. Stop the other program first."
    exit 1
fi

# Bash has no web server, so we use the ready-made one that comes with Linux.
# 127.0.0.1 means only this computer can open the dashboard.
python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
WEB_PID=$!
trap stop_all INT TERM

# Wait for the web server, so Guard Dog sees port 8080 as normal
for _ in {1..50}; do port_in_use && break; sleep 0.1; done
if ! port_in_use; then
    echo "The web server did not start. Install it with: sudo apt install python3"
    exit 1
fi

for service in "${SERVICES[@]}"; do
    bash "$service" &
    PIDS[$service]=$!
done
echo "SysPet is running. Open http://localhost:$PORT  (press Ctrl+C to stop)"

# If a service stops, start it again
while true; do
    sleep 2
    for service in "${SERVICES[@]}"; do
        if ! kill -0 "${PIDS[$service]}" 2>/dev/null; then
            echo "$service stopped. Starting it again..."
            bash "$service" &
            PIDS[$service]=$!
        fi
    done
done
