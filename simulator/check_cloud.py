#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Kiem tra nhanh trang thai cloud + du lieu moi nhat (dung cho buoi demo)."""
import json
import sys
import urllib.request

BASE = "https://smart-parking-ltdd2.onrender.com"


def get(path):
    with urllib.request.urlopen(BASE + path, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def main():
    print("=" * 64)
    print("TRANG THAI SERVER CLOUD")
    print("=" * 64)
    dev = get("/api/device")
    print(f"  thiet bi that (real) online : {dev['real']['online']}")
    print(f"  thiet bi ao  (virtual) active: {dev['virtual']['active']}")
    print(f"  broker clients              : {dev['broker']['clients']}")
    print(f"  broker target               : {dev['broker']['target']}")

    br = get("/api/bridge")
    print(f"  embedded broker clients     : {br['embedded']['clients']}")

    print()
    print("=" * 64)
    print("DU LIEU MOI NHAT (sinh ra tu THIET BI THAT qua broker)")
    print("=" * 64)
    print("-- 8 dat cho gan nhat --")
    for b in get("/api/bookings?limit=8"):
        print(f"   {b['slot']:<4} {b.get('user',''):<8} {b.get('action',''):<10} ok={b.get('ok')}")

    print("-- 8 hoa don gan nhat --")
    for r in get("/api/receipts?limit=8"):
        print(f"   {r['slot']:<4} {r.get('user',''):<8} {r.get('minutes',0):>4} phut  {r.get('fee',0):>7} VND")

    print("-- 5 log RFID gan nhat --")
    for x in get("/api/rfid?limit=5"):
        print(f"   {x.get('card',''):<14} {x.get('slot',''):<4} {x.get('event',''):<6} {x.get('user','')}")

    print("-- 6 o gui --")
    for k, v in get("/api/slots").items():
        flag = "CO XE" if v.get("occupied") else ("DAT " if v.get("reservedBy") else "TRONG")
        print(f"   {k}: {flag:<6} user={v.get('currentUser') or v.get('reservedBy') or '-'}")

    print()
    print("=" * 64)
    st = get("/api/stats")
    print(f"TONG DOANH THU : {st['totalRevenue']:,} VND")
    print(f"PHIEN XE      : {st['totalSessions']}")
    print("7 NGAY:")
    for d in st["days"]:
        print(f"   {d['date']}  {d['revenue']:>9,} VND  ({d['sessions']} phien)")
    print("TOP NGUOI DUNG:")
    for u in st["topUsers"][:6]:
        print(f"   {u['user']:<8} {u['sessions']} phien")
    return 0


if __name__ == "__main__":
    sys.exit(main())
