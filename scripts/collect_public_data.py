#!/usr/bin/env python3
"""공공데이터포털(data.go.kr) 수집기.

- 국토부 실거래가(아파트·연립다세대 매매/전월세)를 관심 지역별로 모은다.
- 온비드 부동산 물건목록(공매)을 설정된 요청주소로 모으고 관심 지역만 남긴다.
- 결과를 data/ 아래 JSON과 날짜별 요약 마크다운으로 저장한다.

인증키는 환경변수 DATA_GO_KR_KEY 로만 받는다. 키는 로그와 파일에 남기지 않는다.
외부 라이브러리 없이 파이썬 표준 라이브러리만 쓴다.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import statistics
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT / "config" / "collect.json"
DATA_DIR = ROOT / "data"
KST = dt.timezone(dt.timedelta(hours=9))


class ApiError(Exception):
    pass


# ---------------------------------------------------------------- parsing
def _xml_items(text: str) -> tuple[list[dict], int | None]:
    root = ET.fromstring(text)
    # 인증 오류 등은 OpenAPI_ServiceResponse 형식으로 온다.
    auth_msg = root.findtext(".//returnAuthMsg")
    if auth_msg:
        raise ApiError(f"인증/호출 오류: {auth_msg} ({root.findtext('.//returnReasonCode')})")
    code = root.findtext(".//header/resultCode")
    if code is not None and code.strip() not in ("00", "000", "0"):
        raise ApiError(f"결과 코드 {code}: {root.findtext('.//header/resultMsg')}")
    items = []
    for item in root.iter("item"):
        items.append({child.tag: (child.text or "").strip() for child in item})
    total = root.findtext(".//body/totalCount")
    return items, int(total) if total and total.strip().isdigit() else None


def _json_items(data: dict) -> tuple[list[dict], int | None]:
    resp = data.get("response", data)
    header = resp.get("header", {})
    code = str(header.get("resultCode", "00"))
    if code not in ("00", "000", "0"):
        raise ApiError(f"결과 코드 {code}: {header.get('resultMsg')}")
    body = resp.get("body", {}) or {}
    items = body.get("items") or []
    if isinstance(items, dict):
        items = items.get("item", [])
    if isinstance(items, dict):
        items = [items]
    total = body.get("totalCount")
    try:
        total = int(total) if total is not None else None
    except (TypeError, ValueError):
        total = None
    return [dict(i) for i in items], total


def parse_response(text: str) -> tuple[list[dict], int | None]:
    """XML이든 JSON이든 (items, totalCount)를 돌려준다."""
    stripped = text.lstrip()
    if stripped.startswith("{"):
        return _json_items(json.loads(stripped))
    if stripped.startswith("<"):
        return _xml_items(stripped)
    raise ApiError(f"알 수 없는 응답 형식: {stripped[:80]!r}")


def to_number(value) -> float | None:
    if value is None:
        return None
    s = str(value).replace(",", "").strip()
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


# ---------------------------------------------------------------- http
def fetch(url: str, params: dict, key: str, retries: int = 3) -> str:
    # data.go.kr 키는 이미 인코딩된 형태로 발급되는 경우가 있어 그대로 붙인다.
    query = urllib.parse.urlencode(params)
    full = f"{url}?serviceKey={key}&{query}"
    safe = f"{url}?{query}"  # 로그용: 키 제외
    last = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(full, headers={"User-Agent": "public-data-collector/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", errors="replace")
        except (urllib.error.URLError, TimeoutError) as e:
            last = e
            time.sleep(2 * (attempt + 1))
    raise ApiError(f"요청 실패 {safe}: {last}")


def fetch_all(url: str, params: dict, key: str, page_size: int = 1000) -> list[dict]:
    items, page = [], 1
    while True:
        p = dict(params, pageNo=str(page), numOfRows=str(page_size))
        batch, total = parse_response(fetch(url, p, key))
        items.extend(batch)
        if not batch or total is None or len(items) >= total or page >= 20:
            return items
        page += 1


# ---------------------------------------------------------------- collectors
def recent_months(n: int, today: dt.date) -> list[str]:
    months, y, m = [], today.year, today.month
    for _ in range(n):
        months.append(f"{y}{m:02d}")
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    return months


def summarize_trades(items: list[dict], price_field: str) -> dict:
    prices = [p for p in (to_number(i.get(price_field)) for i in items) if p is not None]
    if not prices:
        return {"count": 0}
    return {
        "count": len(prices),
        "median_10k": statistics.median(prices),
        "min_10k": min(prices),
        "max_10k": max(prices),
    }


def collect_trades(cfg: dict, key: str, today: dt.date, log: list[str]) -> dict:
    summary = {}
    for kind, src in cfg["trade_sources"].items():
        for lawd, region in cfg["regions"].items():
            for ym in recent_months(cfg.get("months_back", 2), today):
                try:
                    items = fetch_all(src["url"], {"LAWD_CD": lawd, "DEAL_YMD": ym}, key)
                except ApiError as e:
                    log.append(f"- 실패: {src['name']} {region} {ym}: {e}")
                    continue
                out = DATA_DIR / "trades" / kind / f"{lawd}_{ym}.json"
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_text(json.dumps(items, ensure_ascii=False, indent=1), encoding="utf-8")
                s = summarize_trades(items, src["price_field"])
                summary.setdefault(kind, {}).setdefault(region, {})[ym] = s
                log.append(f"- {src['name']} {region} {ym}: {s['count']}건")
    return summary


def filter_onbid(items: list[dict], keywords: list[str]) -> list[dict]:
    def text(i: dict) -> str:
        return " ".join(str(v) for v in i.values())
    return [i for i in items if any(k in text(i) for k in keywords)]


def collect_onbid(cfg: dict, key: str, log: list[str]) -> list[dict]:
    ob = cfg.get("onbid", {})
    if not ob.get("url"):
        log.append("- 온비드: 요청주소가 설정되지 않아 건너뜀(config/collect.json)")
        return []
    try:
        items = fetch_all(ob["url"], ob.get("params", {}), key, page_size=int(ob.get("params", {}).get("numOfRows", 100)))
    except ApiError as e:
        log.append(f"- 온비드 실패: {e}")
        return []
    picked = filter_onbid(items, ob.get("address_keywords", []))
    out = DATA_DIR / "onbid" / "latest.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(picked, ensure_ascii=False, indent=1), encoding="utf-8")
    log.append(f"- 온비드: 전체 {len(items)}건 중 관심 지역 {len(picked)}건")
    return picked


# ---------------------------------------------------------------- report
def fmt_10k(v) -> str:
    if v is None:
        return "-"
    v = float(v)
    return f"{v / 10000:.2f}억" if v >= 10000 else f"{v:,.0f}만"


def write_report(today: dt.date, summary: dict, onbid: list[dict], log: list[str], cfg: dict) -> Path:
    lines = [f"# 공공데이터 수집 요약 {today.isoformat()}", "", "투자 권유가 아닌 분석용 원자료 요약입니다.", ""]
    for kind, src in cfg["trade_sources"].items():
        if kind not in summary:
            continue
        lines += [f"## {src['name']} (중위값, 만원 단위 원자료)", "", "| 지역 | 월 | 건수 | 중위 | 최저 | 최고 |", "| --- | --- | --- | --- | --- | --- |"]
        for region, months in summary[kind].items():
            for ym, s in sorted(months.items(), reverse=True):
                lines.append(f"| {region} | {ym} | {s['count']} | {fmt_10k(s.get('median_10k'))} | {fmt_10k(s.get('min_10k'))} | {fmt_10k(s.get('max_10k'))} |")
        lines.append("")
    lines += [f"## 온비드 공매 관심 지역 물건: {len(onbid)}건", ""]
    lines += ["## 실행 기록", ""] + log + [""]
    out = DATA_DIR / "daily" / f"{today.isoformat()}.md"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(lines), encoding="utf-8")
    (DATA_DIR / "summary.json").write_text(
        json.dumps({"date": today.isoformat(), "trades": summary, "onbid_count": len(onbid)}, ensure_ascii=False, indent=1),
        encoding="utf-8",
    )
    return out


def main() -> int:
    key = os.environ.get("DATA_GO_KR_KEY", "").strip()
    if not key:
        print("DATA_GO_KR_KEY 가 없습니다. GitHub Settings > Secrets and variables > Actions 에 등록하세요.", file=sys.stderr)
        return 2
    cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    today = dt.datetime.now(KST).date()
    log: list[str] = []
    summary = collect_trades(cfg, key, today, log)
    onbid = collect_onbid(cfg, key, log)
    report = write_report(today, summary, onbid, log, cfg)
    print("\n".join(log))
    print(f"요약 저장: {report.relative_to(ROOT)}")
    # 실거래가가 한 건도 받아지지 않으면(키 오류 등) 워크플로를 실패로 표시해 알 수 있게 한다.
    return 0 if summary else 1


if __name__ == "__main__":
    sys.exit(main())
