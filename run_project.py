#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CHAY DU AN SMART PARKING - 1 LENH
================================

Vay du an o che do CLOUD (Render) - khai bao chinh thuc cho lop LTDD2:

    python run_project.py            # Cloud (Render) - KHUYEN NGHI
    python run_project.py --local    # Local (may cuc) - offline
    python run_project.py --stop     # Tat tat ca process
    python run_project.py --check    # Chi kiem tra trang thai cloud

Cach dung nhanh:
    1. Mo terminal tai thu muc du an
    2. Lenh:  python run_project.py
    3. Mo trinh duyet: https://smart-parking-ltdd2.onrender.com
       (App React Native: dien link do vao "Cai dat ket noi")
    4. Bam nut tren web -> App hien ngay trang thai
    5. Nhan Ctrl+C de dung

Khong can Docker, khong can cai Mosquitto, khong can build ESP32.
"""
import argparse
import os
import socket
import subprocess
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))

CLOUD_URL = "https://smart-parking-ltdd2.onrender.com"
MQTT_WS = "wss://smart-parking-ltdd2.onrender.com/mqtt"
MQTT_USER = "esp32"
MQTT_PASS = "esp32123"


# ---------------------------------------------------------------- mau sac
class C:
    RESET = "\033[0m"; B = "\033[1m"; DIM = "\033[2m"
    RED = "\033[31m"; GRN = "\033[32m"; YEL = "\033[33m"
    CYA = "\033[36m"


def out(msg="", color=""):
    print(f"{color}{msg}{C.RESET}" if color else msg, flush=True)


def rule(title=""):
    line = "=" * 66
    out(line, C.DIM)
    if title:
        out(f"  {title}", C.B)
        out(line, C.DIM)


# ---------------------------------------------------------------- tien ich
def free_port(start=1883, tries=20):
    """Tim cong trong (tranh cong bi chiem)."""
    for p in range(start, start + tries):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind(("127.0.0.1", p))
                return p
            except OSError:
                continue
    return start


def http_json(url, timeout=25):
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            import json
            return json.loads(r.read().decode("utf-8"))
    except Exception:
        return None


def kill_stale():
    """Dung cac process cu cua chinh project (simulator)."""
    killed = 0
    try:
        r = subprocess.run(
            ["powershell", "-NoProfile", "-Command",
             "Get-CimInstance Win32_Process -Filter \"Name='python.exe'\" | "
             "Where-Object { $_.CommandLine -like '*parking_simulator*' } | "
             "Select-Object -ExpandProperty ProcessId"],
            capture_output=True, text=True, timeout=20)
        for pid in r.stdout.split():
            try:
                subprocess.run(["taskkill", "/F", "/PID", pid],
                               capture_output=True, timeout=10)
                killed += 1
            except Exception:
                pass
    except Exception:
        pass
    return killed


# ---------------------------------------------------------------- cloud mode
def run_cloud(args):
    rule("SMART PARKING - CHE DO CLOUD (Render)")
    out(f"  Server    : {CLOUD_URL}")
    out(f"  MQTT-WS   : {MQTT_WS}")
    out(f"  Tai khoan : {MQTT_USER} / {MQTT_PASS}")
    out()

    out("[1/4] Kiem tra server cloud...", C.CYA)
    d = http_json(f"{CLOUD_URL}/api/health")
    if not d:
        out("  [!] Khong goi duoc server cloud.", C.RED)
        out("      - Kiem tra mang / VPN / firewall", C.DIM)
        out("      - Render free co the dang ngu (doi toi da 30-60 giay)", C.DIM)
        out("      - Thu lai:  python run_project.py", C.DIM)
        return 1
    out(f"  OK - broker online, {d.get('slots', 6)} o gui", C.GRN)

    out("[2/4] Dung simulator cu (neu co)...", C.CYA)
    n = kill_stale()
    out(f"  {'Da dung ' + str(n) + ' process cu' if n else 'Khong co process cu'}", C.DIM)

    out("[3/4] Bat thiet bi ao tren cloud...", C.CYA)
    out("  Backend tu dong tat 'thiet bi ao' khi simulator that ket noi.", C.DIM)

    out("[4/4] Khoi dong simulator (thiet bi that) ket noi cloud...", C.CYA)
    cmd = [sys.executable, "-u",
           os.path.join("simulator", "parking_simulator.py"),
           "--mode", args.mode,
           "--ws", MQTT_WS,
           "--user", MQTT_USER,
           "--password", MQTT_PASS,
           "--client-id", f"sim-ltdd2-{int(time.time())}"]
    proc = subprocess.Popen(cmd, cwd=ROOT,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            text=True, encoding="utf-8", errors="replace",
                            bufsize=1)
    log = open(os.path.join(ROOT, "simulator", "_run_cloud.log"), "w",
               encoding="utf-8")

    for line in proc.stdout:
        log.write(line)
        log.flush()
        print(f"  {C.DIM}{line.rstrip()}{C.RESET}", flush=True)
    return proc, log


# ---------------------------------------------------------------- local mode
def run_local(args):
    rule("SMART PARKING - CHE DO LOCAL (may cuc)")
    port = free_port(1883)
    out(f"  Broker se chay o cong {port} (tu dong tranh cong 1883 bi chiem)", C.DIM)
    out()

    out("[1/4] Bat backend local...", C.CYA)
    be = subprocess.Popen(["node", "server.js"], cwd=os.path.join(ROOT, "backend"),
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          text=True, encoding="utf-8", errors="replace",
                          bufsize=1)
    time.sleep(6)
    if http_json("http://127.0.0.1:3000/api/health") is None:
        out("  [!] Backend khong len. Kiem tra node/npm da cai chua.", C.RED)
        out("      cd backend && npm install", C.DIM)
        be.terminate()
        return 1
    out("  Backend OK - http://localhost:3000", C.GRN)

    out("[2/4] Bat simulator local...", C.CYA)
    cmd = [sys.executable, "-u",
           os.path.join("simulator", "parking_simulator.py"),
           "--mode", args.mode,
           "--host", "127.0.0.1", "--port", str(port),
           "--user", MQTT_USER, "--password", MQTT_PASS]
    sim = subprocess.Popen(cmd, cwd=ROOT,
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                           text=True, encoding="utf-8", errors="replace",
                           bufsize=1)
    out("  Simulator dang chay", C.GRN)
    return sim, be


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(add_help=False)
    ap.add_argument("--local", action="store_true", help="Chay local thay vi cloud")
    ap.add_argument("--mode", default="quiet", choices=["demo", "quiet", "chaos"],
                    help="quiet = chi chay khi App lenh (mac dinh), demo = tu dong sinh xe")
    ap.add_argument("--stop", action="store_true", help="Dung tat ca process")
    ap.add_argument("--check", action="store_true", help="Chi kiem tra trang thai cloud")
    args = ap.parse_args()

    if args.stop:
        rule("DUNG TAT CA PROCESS")
        n = kill_stale()
        out(f"  Da dung {n} process simulator.", C.GRN)
        return 0

    if args.check:
        rule("TRANG THAI CLOUD")
        d = http_json(f"{CLOUD_URL}/api/device")
        s = http_json(f"{CLOUD_URL}/api/health/deep")
        if d:
            out(f"  Thiet bi that online : {d['real']['online']}",
                C.GRN if d["real"]["online"] else C.YEL)
            out(f"  Thiet bi ao  active  : {d['virtual']['active']}")
            out(f"  Broker clients       : {d['broker']['clients']}")
        if s:
            st = s.get("storage", {})
            out(f"  Luu tru ben vung     : {st.get('persistent')}",
                C.GRN if st.get("persistent") else C.YEL)
            out(f"  Nguon luu tru        : {st.get('source')}")
        return 0

    procs = []
    try:
        r = run_local(args) if args.local else run_cloud(args)
        if isinstance(r, int):
            return r
        procs = [p for p in r if p]

        rule("SAN SANG")
        if not args.local:
            out(f"  Web Dashboard : {C.B}{CLOUD_URL}{C.RESET}")
        else:
            out(f"  Web Dashboard : {C.B}http://localhost:3000{C.RESET}")
        out("  App React Native : dien link tren vao 'Cai dat ket noi'")
        out(f"  Che do simulator : {args.mode}"
            + ("  (chi chay khi co lenh tu App)" if args.mode == "quiet" else ""))
        out()
        out("  Nhan Ctrl+C de dung.", C.YEL)

        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            out()
            out("Dung...", C.YEL)
    finally:
        for p in procs:
            try:
                p.terminate()
            except Exception:
                pass
        time.sleep(1)
        for p in procs:
            try:
                p.kill()
            except Exception:
                pass
        out("Da dong tat ca process.", C.GRN)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        out("\nDa dung.", C.YEL)
        sys.exit(0)
