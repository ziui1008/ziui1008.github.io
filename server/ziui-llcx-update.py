#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Refresh the Aliyun CDT mainland-China traffic snapshot for llcx.html.

Runs on the always-on server via systemd timer. Standard library only.
Credentials are read from environment variables or /etc/ziui-llcx.env.
"""
from __future__ import annotations

import base64
import datetime as dt
import hashlib
import hmac
import json
import math
import os
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from zoneinfo import ZoneInfo

ENDPOINT = "https://cdt.aliyuncs.com/"
API_VERSION = "2021-08-13"
ACTION = "ListCdtInternetTraffic"
BALANCE_ENDPOINT = "https://business.aliyuncs.com/"
BALANCE_API_VERSION = "2017-12-14"
BALANCE_ACTION = "QueryAccountBalance"
GIB = 1024 ** 3
PRICE_PER_GB = 0.8
ENV_FILE = os.environ.get("CDT_ENV_FILE", "/etc/ziui-llcx.env")
OUT_FILE = os.environ.get("CDT_OUTPUT", "/opt/ziui-llcx/llcx.json")


def load_env_file(path: str) -> None:
    if not os.path.isfile(path):
        return
    with open(path, "r", encoding="utf-8") as fh:
        for raw in fh:
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def pct(value) -> str:
    # Aliyun RPC V1 signing uses RFC3986 percent-encoding.
    return urllib.parse.quote(str(value), safe="-_.~")


def build_rpc_url(endpoint: str, action: str, version: str, region: str,
                  access_key_id: str, access_key_secret: str,
                  now: dt.datetime | None = None) -> str:
    now = now or dt.datetime.now(dt.timezone.utc)
    params = {
        "AccessKeyId": access_key_id,
        "Action": action,
        "Format": "JSON",
        "RegionId": region,
        "SignatureMethod": "HMAC-SHA1",
        "SignatureNonce": str(uuid.uuid4()),
        "SignatureVersion": "1.0",
        "Timestamp": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "Version": version,
    }
    canonical = "&".join(f"{pct(k)}={pct(params[k])}" for k in sorted(params))
    string_to_sign = "GET&%2F&" + pct(canonical)
    digest = hmac.new((access_key_secret + "&").encode("utf-8"), string_to_sign.encode("utf-8"), hashlib.sha1).digest()
    signature = base64.b64encode(digest).decode("ascii")
    return f"{endpoint}?{canonical}&Signature={pct(signature)}"


def build_signed_url(access_key_id: str, access_key_secret: str, now: dt.datetime | None = None) -> str:
    return build_rpc_url(ENDPOINT, ACTION, API_VERSION, "cn-hongkong",
                         access_key_id, access_key_secret, now)


def build_balance_url(access_key_id: str, access_key_secret: str, now: dt.datetime | None = None) -> str:
    return build_rpc_url(BALANCE_ENDPOINT, BALANCE_ACTION, BALANCE_API_VERSION, "cn-hangzhou",
                         access_key_id, access_key_secret, now)


def traffic_items(body: dict):
    if not isinstance(body, dict):
        return None
    holders = [body]
    if isinstance(body.get("Data"), dict):
        holders.append(body["Data"])
    for holder in holders:
        raw = holder.get("TrafficDetails")
        if raw is None:
            continue
        if isinstance(raw, list):
            return raw
        if isinstance(raw, dict) and isinstance(raw.get("Item"), list):
            return raw["Item"]
    return None


def parse_traffic(body: dict):
    items = traffic_items(body)
    if items is None:
        return None
    mainland = 0.0
    overseas = 0.0
    details = []
    for item in items:
        if not isinstance(item, dict):
            continue
        try:
            nbytes = float(item.get("Traffic"))
        except (TypeError, ValueError):
            return None
        if not math.isfinite(nbytes) or nbytes < 0:
            return None
        region_raw = item.get("BusinessRegionId")
        region = region_raw.strip() if isinstance(region_raw, str) else ""
        is_mainland = (not region) or (region.startswith("cn-") and region != "cn-hongkong")
        if is_mainland:
            mainland += nbytes
        else:
            overseas += nbytes
        details.append({
            "region": region or "(unknown)",
            "bytes": nbytes,
        })
    return {"mainlandBytes": mainland, "overseasBytes": overseas, "details": details}


def round_half_up(value: float, digits: int = 5) -> float:
    p = 10 ** digits
    return math.floor(value * p + 0.5) / p


def build_snapshot(parsed: dict, quota_gb: float, now: dt.datetime | None = None,
                   balance: dict | None = None) -> dict:
    now = now or dt.datetime.now(dt.timezone.utc)
    used_gb = parsed["mainlandBytes"] / GIB
    remaining_gb = max(0.0, quota_gb - used_gb)
    quota_bytes = quota_gb * GIB
    overage_bytes = max(0.0, parsed["mainlandBytes"] - quota_bytes)
    overage_gb = overage_bytes / GIB
    overage_fee = round_half_up(overage_gb * PRICE_PER_GB, 4)
    used_percent = round(used_gb / quota_gb * 100) if quota_gb > 0 else 0
    remaining_percent = max(0, round(remaining_gb / quota_gb * 100)) if quota_gb > 0 else 0
    month = now.astimezone(ZoneInfo("Asia/Shanghai")).strftime("%Y-%m")
    raw_bytes = parsed["mainlandBytes"]
    used_bytes = int(raw_bytes) if float(raw_bytes).is_integer() else raw_bytes
    quota_value = int(quota_gb) if float(quota_gb).is_integer() else quota_gb
    updated_at = now.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + f"{now.microsecond // 1000:03d}Z"
    return {
        "ok": True,
        "region": "中国内地",
        "month": month,
        "usedBytes": used_bytes,
        "quotaGB": quota_value,
        "usedGB": round_half_up(used_gb, 5),
        "remainingGB": round_half_up(remaining_gb, 5),
        "usedPercent": used_percent,
        "remainingPercent": remaining_percent,
        "pricePerGB": PRICE_PER_GB,
        "isOverQuota": overage_bytes > 0,
        "overageBytes": int(overage_bytes) if float(overage_bytes).is_integer() else overage_bytes,
        "overageGB": round_half_up(overage_gb, 5),
        "overageFeeCNY": overage_fee,
        "updatedAt": updated_at,
        "source": "aliyun-openapi",
        "consoleUrl": "https://cdt.console.aliyun.com/overview",
        "balance": balance if isinstance(balance, dict) else {"ok": False},
    }


def fetch_traffic(access_key_id: str, access_key_secret: str) -> dict:
    last_error = None
    for attempt in range(1, 4):
        try:
            url = build_signed_url(access_key_id, access_key_secret)
            req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "ziui-llcx/1.0"})
            with urllib.request.urlopen(req, timeout=20) as resp:
                text = resp.read().decode("utf-8", "replace")
                body = json.loads(text)
            if isinstance(body, dict) and body.get("Code") and "TrafficDetails" not in body and "Data" not in body:
                err = RuntimeError(f"Aliyun API {body.get('Code')}: {body.get('Message', 'unknown error')}")
                err.retryable = str(body.get("Code", "")).startswith(("Throttling", "ServiceUnavailable", "InternalError"))
                raise err
            if traffic_items(body) is None:
                err = RuntimeError("Aliyun API response has no TrafficDetails")
                err.retryable = True
                raise err
            return body
        except urllib.error.HTTPError as exc:
            text = exc.read().decode("utf-8", "replace") if exc.fp else ""
            try:
                body = json.loads(text)
            except Exception:
                body = {}
            code = body.get("Code", f"HTTP_{exc.code}")
            message = body.get("Message", "request failed")
            request_id = f" RequestId={body.get('RequestId')}" if body.get("RequestId") else ""
            err = RuntimeError(f"Aliyun API {code}: {message} (HTTP {exc.code}){request_id}")
            err.retryable = exc.code >= 500 or exc.code == 429 or str(code).startswith(("Throttling", "ServiceUnavailable", "InternalError"))
            last_error = err
        except Exception as exc:  # network errors/timeouts/parse-errors are retryable
            last_error = exc
            if not getattr(exc, "retryable", True):
                raise
        if attempt < 3:
            time.sleep(attempt * 0.8)
    raise last_error or RuntimeError("Aliyun API request failed")


def parse_balance(body: dict) -> dict | None:
    if not isinstance(body, dict) or body.get("Success") is not True:
        return None
    data = body.get("Data")
    if not isinstance(data, dict):
        return None

    def amount(key: str):
        try:
            value = float(data.get(key))
        except (TypeError, ValueError):
            return None
        return value if math.isfinite(value) else None

    available = amount("AvailableAmount")
    if available is None:
        return None
    currency = data.get("Currency")
    if not isinstance(currency, str) or not currency.strip():
        currency = "CNY"
    return {
        "ok": True,
        "currency": currency.strip().upper(),
        "available": available,
        "cash": amount("AvailableCashAmount"),
        "credit": amount("CreditAmount"),
        "mybankCredit": amount("MybankCreditAmount"),
        "quotaLimit": amount("QuotaLimit"),
    }


def fetch_balance(access_key_id: str, access_key_secret: str) -> dict:
    last_error = None
    for attempt in range(1, 4):
        try:
            url = build_balance_url(access_key_id, access_key_secret)
            req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "ziui-llcx/1.0"})
            with urllib.request.urlopen(req, timeout=20) as resp:
                body = json.loads(resp.read().decode("utf-8", "replace"))
            if not isinstance(body, dict) or body.get("Success") is not True:
                code = body.get("Code") if isinstance(body, dict) else "InvalidResponse"
                message = body.get("Message") if isinstance(body, dict) else "invalid response"
                err = RuntimeError(f"Aliyun balance API {code}: {message}")
                err.retryable = str(code).startswith(("Throttling", "ServiceUnavailable", "InternalError")) or str(code) in ("500", "502", "503", "504")
                raise err
            parsed = parse_balance(body)
            if parsed is None:
                err = RuntimeError("Aliyun balance API response has no usable balance")
                err.retryable = True
                raise err
            return parsed
        except urllib.error.HTTPError as exc:
            text = exc.read().decode("utf-8", "replace") if exc.fp else ""
            try:
                body = json.loads(text)
            except Exception:
                body = {}
            code = body.get("Code", f"HTTP_{exc.code}")
            message = body.get("Message", "request failed")
            request_id = f" RequestId={body.get('RequestId')}" if body.get("RequestId") else ""
            err = RuntimeError(f"Aliyun balance API {code}: {message} (HTTP {exc.code}){request_id}")
            err.retryable = exc.code >= 500 or exc.code == 429 or str(code).startswith(("Throttling", "ServiceUnavailable", "InternalError"))
            last_error = err
        except Exception as exc:
            last_error = exc
            if not getattr(exc, "retryable", True):
                raise
        if attempt < 3:
            time.sleep(attempt * 0.8)
    raise last_error or RuntimeError("Aliyun balance API request failed")


def write_atomic(path: str, snapshot: dict) -> None:
    dirname = os.path.dirname(path) or "."
    os.makedirs(dirname, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".llcx.", suffix=".json", dir=dirname)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n")
        os.chmod(tmp, 0o644)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def main() -> int:
    load_env_file(ENV_FILE)
    access_key_id = os.environ.get("ALIYUN_ACCESS_KEY_ID", "").strip()
    access_key_secret = os.environ.get("ALIYUN_ACCESS_KEY_SECRET", "").strip()
    if not access_key_id or not access_key_secret:
        raise RuntimeError("missing ALIYUN_ACCESS_KEY_ID / ALIYUN_ACCESS_KEY_SECRET")
    quota_gb = float(os.environ.get("CDT_QUOTA_GB", "20"))
    if not math.isfinite(quota_gb) or quota_gb <= 0:
        raise RuntimeError("CDT_QUOTA_GB must be positive")
    body = fetch_traffic(access_key_id, access_key_secret)
    parsed = parse_traffic(body)
    if parsed is None:
        raise RuntimeError("unable to parse traffic details from Aliyun response")
    balance_error = None
    try:
        balance = fetch_balance(access_key_id, access_key_secret)
    except Exception as exc:
        balance = {"ok": False}
        balance_error = str(exc)
    snapshot = build_snapshot(parsed, quota_gb, balance=balance)
    write_atomic(OUT_FILE, snapshot)
    details = ", ".join(f"{d['region']}:{d['bytes'] / GIB:.5f}GB" for d in parsed["details"]) or "no traffic"
    overage = ""
    if snapshot["isOverQuota"]:
        overage = f", overage {snapshot['overageGB']} GB (~CNY {snapshot['overageFeeCNY']})"
    print(
        f"updated {OUT_FILE}: mainland used {snapshot['usedGB']}/{snapshot['quotaGB']} GB, "
        f"remaining {snapshot['remainingGB']} GB ({snapshot['usedPercent']}%){overage}; {details}",
        flush=True,
    )
    if balance.get("ok"):
        print(
            f"balance: available {balance['available']:.2f} {balance['currency']}, "
            f"cash {balance['cash'] if balance['cash'] is not None else 'n/a'}",
            flush=True,
        )
    else:
        print(f"warning: balance unavailable: {balance_error}", file=sys.stderr, flush=True)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(f"ziui-llcx-update failed: {exc}", file=sys.stderr, flush=True)
        sys.exit(1)
