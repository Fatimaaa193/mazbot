"""Start SysPet: the dashboard, Senses, Brain and Guard Dog.

Run:   python run.py        (Linux / WSL: python3 run.py)
Open:  http://localhost:8080
Stop:  Ctrl+C
"""
import functools
import http.server
import os
import subprocess
import sys
import threading
import time

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PORT = 8080

SERVICES = {
    "Senses": os.path.join("senses", "logger.py"),
    "Brain": os.path.join("brain", "brain.py"),
    "Guard Dog": os.path.join("guard", "guard_dog.py"),
}


class DashboardHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Always send the newest files, never an old browser copy
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass  # Do not print every page request


def start_service(script):
    env = dict(os.environ, PYTHONUNBUFFERED="1", PYTHONUTF8="1")
    return subprocess.Popen([sys.executable, os.path.join(BASE_DIR, script)], cwd=BASE_DIR, env=env)


def main():
    # The web server starts first, so Guard Dog sees port 8080 as normal
    handler = functools.partial(DashboardHandler, directory=BASE_DIR)
    try:
        # 127.0.0.1 means only this computer can open the dashboard
        server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    except OSError:
        sys.exit(f"Port {PORT} is already in use. Stop the other program first.")
    threading.Thread(target=server.serve_forever, daemon=True).start()

    processes = {name: start_service(script) for name, script in SERVICES.items()}
    print(f"SysPet is running. Open http://localhost:{PORT}  (press Ctrl+C to stop)")

    try:
        while True:
            time.sleep(2)
            for name, process in processes.items():
                if process.poll() is not None:
                    print(f"{name} stopped. Starting it again...")
                    processes[name] = start_service(SERVICES[name])
    except KeyboardInterrupt:
        print("\nStopping SysPet...")
    finally:
        for process in processes.values():
            process.terminate()
        for process in processes.values():
            process.wait()
        server.shutdown()


if __name__ == "__main__":
    main()
