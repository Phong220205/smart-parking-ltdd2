#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CHUNG MINH LUONG DU LIEU: App (MQTT-WS) <-- Broker (cloud) <-- Thiet bi that

Script nay dang ky lam CLIENT APP tren broker cloud (user `app` / `app123`),
subscribe dung 8 topic ma React Native subscribe, roi in ra moi tin nhan
nhan duoc.

Dung:
    python simulator/proof_app_receives.py
    python simulator/proof_app_receives.py --seconds 60
"""
import argparse
import json
import sys
import time

import paho.mqtt.client as mqtt

DEFAULT_WS = "wss://smart-parking-ltdd2.onrender.com/mqtt"

# Khớp CHINH XAC app/src/parkingMqtt.js
APP_TOPICS = [
    "parking/slot/+/status",
    "parking/slots/snapshot",
    "parking/booking/+/state",
    "parking/gate/barrier/state",
    "parking/gate/rfid",
    "parking/billing/receipt",
    "parking/system/heartbeat",
    "parking/system/status",
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ws", default=DEFAULT_WS)
    ap.add_argument("--user", default="app")
    ap.add_argument("--password", default="app123")
    ap.add_argument("--seconds", type=int, default=60)
    args = ap.parse_args()

    # [FIX] Python buffer stdout khi redirect ra file -> log khong ghi ngay,
    #   phai doi flush=True (hoac -u) de doc realtime trong khi chay.
    def out(msg=""):
        print(msg, flush=True)

    received = []
    t_end = time.time() + args.seconds

    def on_connect(c, u, f, rc, props=None):
        out(f"[APP] Ket noi broker rc={rc}")
        # [FIX] paho 2.x: subscribe() CHAP nhan list phai la list of
        #   (topic, qos) tuples. Neu truyen list string thuong -> paho co
        #   unpack tung chuoi thanh 2 phan tu -> ValueError "too many values
        #   to unpack" va on_connect bi nem loi -> client KHONG subscribe duoc.
        topics_qos = [(t, 0) for t in APP_TOPICS]
        result, mid = c.subscribe(topics_qos)
        out(f"[APP] Da subscribe {len(APP_TOPICS)} topic (nhu React Native) -> result={result} mid={mid}")

    def on_subscribe(c, u, mid, granted, props=None):
        out(f"[APP] Subscribe xac nhan mid={mid}: {granted}")

    def on_message(c, u, msg):
        try:
            payload = json.loads(msg.payload.decode("utf-8", "replace"))
        except Exception:
            payload = msg.payload[:200]
        received.append((msg.topic, payload))
        out(f"[APP] <== {msg.topic}")
        out(f"      {json.dumps(payload, ensure_ascii=False)[:300]}")

    # [FIX] paho-mqtt >= 2.0 BAT BUOC phai khai bao transport="websockets"
    #   khi noi bang WebSocket. Khong co tham so nay -> client.connect() that bai
    #   im lang (khong bao loi), on_connect khong bao gio chay.
    #   => giong y het simulator/parking_simulator.py dong 100-106.
    client = mqtt.Client(
        client_id=f"app-proof-{int(time.time())}",
        protocol=mqtt.MQTTv311,
        transport="websockets",
    )
    client.username_pw_set(args.user, args.password)
    client.on_connect = on_connect
    client.on_message = on_message
    client.on_subscribe = on_subscribe

    # TLS + WebSocket
    import ssl
    ctx = ssl.create_default_context()
    client.tls_set_context(ctx)
    client.ws_set_options(path="/mqtt")
    client.connect(args.ws.split("/")[2], 443, 60)
    client.loop_start()

    out(f"[APP] Dang lang nghe {args.seconds}s - ban hay BAM BUT tren App/Web...")
    out("=" * 70)
    try:
        while time.time() < t_end:
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        client.loop_stop()
        client.disconnect()

    out("=" * 70)
    out(f"[APP] Tong nhan duoc: {len(received)} tin nhan")
    counts = {}
    for t, _ in received:
        counts[t] = counts.get(t, 0) + 1
    for t, n in sorted(counts.items()):
        out(f"   {n:>3}x  {t}")
    if not received:
        out("   (chua co tin nhan nao - thu bam nut tren App/Web)")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
