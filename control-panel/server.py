#!/usr/bin/env python3
"""RAFFPOYB Cyber Lab — web control panel.

A tiny, dependency-free control plane (Python stdlib only) that drives the
docker-compose lab and serves a single-page dashboard.

Security:
  * Binds to 127.0.0.1 ONLY. It shells out to `docker compose`, which is
    root-equivalent, so it must never be exposed beyond localhost.
  * Only a fixed whitelist of services and compose actions can be invoked;
    nothing from the browser is passed to a shell.

Usage:  python3 server.py [--port 7474]
"""
from __future__ import annotations
import argparse
import json
import subprocess
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")

# service -> metadata shown in the UI. Also the whitelist of what may be acted on.
TARGETS = [
    {"id": "toolbox",     "name": "Attacker Toolbox", "category": "tools",
     "url": None, "note": "Kali shell — lab shell / docker compose exec toolbox bash"},
    {"id": "dvwa",        "name": "DVWA",             "category": "web",
     "url": "http://127.0.0.1:8081", "note": "Damn Vulnerable Web App — login admin / password"},
    {"id": "juiceshop",   "name": "OWASP Juice Shop", "category": "web",
     "url": "http://127.0.0.1:8082", "note": "Modern vulnerable web app"},
    {"id": "webgoat",     "name": "OWASP WebGoat",    "category": "web",
     "url": "http://127.0.0.1:8083/WebGoat", "note": "Lessons-based web security (profile: web-extra)"},
    {"id": "weak-target", "name": "Weak Host",        "category": "net",
     "url": None, "note": "Weak SSH/FTP box — reach from toolbox: nmap weak-target (profile: net)"},
]
VALID_IDS = {t["id"] for t in TARGETS}
PROFILE_ARGS = ["--profile", "web-extra", "--profile", "net"]


def compose(*args: str, timeout: int = 600) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["docker", "compose", *args],
        cwd=ROOT, capture_output=True, text=True, timeout=timeout,
    )


def running_services() -> set[str]:
    """Names of services currently running."""
    cp = compose("ps", "--services", "--filter", "status=running", timeout=30)
    if cp.returncode != 0:
        return set()
    return {s.strip() for s in cp.stdout.splitlines() if s.strip()}


def docker_ok() -> tuple[bool, str]:
    cp = subprocess.run(["docker", "info"], capture_output=True, text=True, timeout=30)
    if cp.returncode != 0:
        return False, "Docker daemon unreachable — is Docker running?"
    return True, "ok"


def containment() -> dict:
    """Quick read of the safety posture from the compose file."""
    path = os.path.join(ROOT, "docker-compose.yml")
    try:
        txt = open(path, encoding="utf-8").read()
    except OSError:
        return {"internal_network": False, "localhost_only": False}
    internal = "internal: true" in txt
    # any published port not pinned to 127.0.0.1 is a red flag
    pub = re.findall(r'-\s*"?([0-9.]+):\d+:\d+"?', txt)
    localhost_only = bool(pub) and all(p == "127.0.0.1" for p in pub)
    return {"internal_network": internal, "localhost_only": localhost_only}


def status_payload() -> dict:
    ok, msg = docker_ok()
    run = running_services() if ok else set()
    targets = []
    for t in TARGETS:
        targets.append({**t, "state": "up" if t["id"] in run else "down"})
    return {
        "docker_ok": ok, "docker_msg": msg,
        "containment": containment(),
        "targets": targets,
        "any_up": bool(run),
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "raffpoyb-lab/1.0"

    def log_message(self, fmt, *a):  # quieter console
        pass

    # ---- helpers ----
    def _send(self, code: int, body: bytes, ctype: str):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, obj, code: int = 200):
        self._send(code, json.dumps(obj).encode(), "application/json")

    def _static(self, path: str):
        safe = os.path.normpath(path).lstrip("/")
        if safe in ("", "."):
            safe = "index.html"
        full = os.path.join(STATIC, safe)
        if not full.startswith(STATIC) or not os.path.isfile(full):
            return self._send(404, b"not found", "text/plain")
        ctype = {
            ".html": "text/html; charset=utf-8",
            ".js": "application/javascript",
            ".css": "text/css",
        }.get(os.path.splitext(full)[1], "application/octet-stream")
        with open(full, "rb") as f:
            self._send(200, f.read(), ctype)

    # ---- routing ----
    def do_GET(self):
        if self.path.startswith("/api/status"):
            return self._json(status_payload())
        self._static("index.html" if self.path == "/" else self.path)

    def do_HEAD(self):
        self.do_GET()

    def do_POST(self):
        try:
            parts = [p for p in self.path.split("/") if p]
            # /api/up , /api/down , /api/service/<id>/<start|stop|restart>
            if self.path == "/api/up":
                cp = compose(*PROFILE_ARGS, "up", "-d")
                return self._action_result(cp)
            if self.path == "/api/up/core":
                cp = compose("up", "-d")
                return self._action_result(cp)
            if self.path == "/api/down":
                cp = compose("down")
                return self._action_result(cp)
            if len(parts) == 4 and parts[0] == "api" and parts[1] == "service":
                svc, action = parts[2], parts[3]
                if svc not in VALID_IDS:
                    return self._json({"ok": False, "error": "unknown service"}, 400)
                if action == "start":
                    cp = compose("up", "-d", svc)      # naming it auto-enables its profile
                elif action == "stop":
                    cp = compose("stop", svc)
                elif action == "restart":
                    cp = compose("restart", svc)
                else:
                    return self._json({"ok": False, "error": "unknown action"}, 400)
                return self._action_result(cp)
            self._json({"ok": False, "error": "no such endpoint"}, 404)
        except subprocess.TimeoutExpired:
            self._json({"ok": False, "error": "docker compose timed out"}, 504)
        except Exception as e:  # noqa: BLE001
            self._json({"ok": False, "error": str(e)}, 500)

    def _action_result(self, cp: subprocess.CompletedProcess):
        self._json({
            "ok": cp.returncode == 0,
            "code": cp.returncode,
            "stdout": cp.stdout[-4000:],
            "stderr": cp.stderr[-4000:],
        })


def main():
    ap = argparse.ArgumentParser(description="RAFFPOYB Cyber Lab control panel")
    ap.add_argument("--port", type=int, default=int(os.environ.get("LAB_UI_PORT", "7474")))
    ap.add_argument("--host", default="127.0.0.1", help="keep this 127.0.0.1")
    args = ap.parse_args()

    httpd = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"RAFFPOYB Cyber Lab control panel → http://{args.host}:{args.port}")
    print("Serving from:", ROOT)
    print("Ctrl-C to stop.")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nbye.")


if __name__ == "__main__":
    main()
