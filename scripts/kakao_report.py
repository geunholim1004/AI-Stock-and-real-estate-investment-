#!/usr/bin/env python3
"""아침 경공매 카톡 보고 (Claude 없이 GitHub Actions에서 실행).

1. 수집기가 저장한 data/onbid/latest.json(온비드 공매)을 투자 원칙으로 거른다.
   지역: 중랑·송파(방이·오금·잠실)·서초·강동 / 종류: 아파트·빌라(다세대·연립) / 감정가 3억 이하.
   최저입찰가가 자기자본 8천만으로 살 수 있는 상한(약 1.7억, 대출 60% 가정) 이하면 '자기자본 내'로 표시.
2. 전체 내용은 data/daily/auction-YYYY-MM-DD.md 에 쓰고, 카톡에는 200자 요약 + 링크를 보낸다.

환경변수(전부 GitHub Secrets): KAKAO_REST_API_KEY, KAKAO_REFRESH_TOKEN, (선택) KAKAO_CLIENT_SECRET
없으면 카톡 발송만 건너뛰고 파일은 만든다. 키·토큰은 로그와 파일에 남기지 않는다.
표준 라이브러리만 쓴다.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
KST = dt.timezone(dt.timedelta(hours=9))

REGIONS = ["중랑구", "송파구", "서초구", "강동구"]
SONGPA_DONGS = ["방이동", "오금동", "잠실"]  # 송파구는 이 동만
TYPES = ["아파트", "다세대", "연립", "빌라", "도시형생활주택"]
MAX_APPRAISAL_WON = 300_000_000
EQUITY_CAP_BID_WON = 170_000_000  # 자기자본 8천만·대출 60% 기준 최대 낙찰가(경매 모형 README)
REPO = os.environ.get("GITHUB_REPOSITORY", "geunholim1004/AI-Stock-and-real-estate-investment-")


def _text(item: dict) -> str:
    return " ".join(str(v) for v in item.values() if v is not None)


def _amount(item: dict, patterns: list[str]) -> int | None:
    """필드 이름이 서비스마다 달라서 이름 패턴으로 금액(원)을 찾는다."""
    for k, v in item.items():
        if any(re.search(p, k, re.I) for p in patterns):
            try:
                n = int(float(str(v).replace(",", "")))
            except ValueError:
                continue
            if n > 0:
                return n
    return None


def appraisal(item: dict) -> int | None:
    return _amount(item, [r"apsl", r"appr", r"감정"])


def min_bid(item: dict) -> int | None:
    return _amount(item, [r"minBid", r"lowst", r"최저"])


def pick(items: list[dict]) -> list[dict]:
    out = []
    for it in items:
        t = _text(it)
        if not any(r in t for r in REGIONS):
            continue
        if "송파구" in t and not any(d in t for d in SONGPA_DONGS):
            continue
        if not any(ty in t for ty in TYPES):
            continue
        ap = appraisal(it)
        if ap is None or ap > MAX_APPRAISAL_WON:
            continue
        mb = min_bid(it)
        out.append({"raw": it, "appraisal": ap, "min_bid": mb,
                    "in_equity": mb is not None and mb <= EQUITY_CAP_BID_WON})
    out.sort(key=lambda c: (not c["in_equity"], c["min_bid"] or c["appraisal"]))
    return out


def eok(won: int | None) -> str:
    if won is None:
        return "?"
    man = won / 10_000
    return f"{man / 10_000:.2f}억" if man >= 10_000 else f"{man:,.0f}만"


def name_of(item: dict) -> str:
    for k in ("cltrNm", "ldnmAdrs", "nmrdAdrs", "물건명", "소재지"):
        if item.get(k):
            return str(item[k])[:40]
    return _text(item)[:40]


def build(today: dt.date, picked: list[dict], onbid_status: str) -> tuple[str, str]:
    d = today.isoformat()
    md = [f"# 경공매 아침 보고 {d}", "", "투자 권유가 아닌 분석 보조입니다. 권리관계는 원문(등기부·명세서)으로 확인하세요.", "",
          f"- 온비드 상태: {onbid_status}",
          "- 법원경매: 공식 API가 없어 자동 보고에서 빠집니다(주 1회 Claude/제니 확인).", "",
          f"## 조건 맞는 온비드 공매 {len(picked)}건", ""]
    if picked:
        md += ["| 물건 | 감정가 | 최저입찰가 | 자기자본 8천만 내 |", "| --- | --- | --- | --- |"]
        for c in picked:
            md.append(f"| {name_of(c['raw'])} | {eok(c['appraisal'])} | {eok(c['min_bid'])} | {'예' if c['in_equity'] else '아니오'} |")
    else:
        md.append("오늘은 조건에 맞는 물건이 없습니다.")
    full = "\n".join(md) + "\n"

    head = f"[경공매 {today:%m/%d}] 온비드 후보 {len(picked)}건"
    if onbid_status != "정상":
        head += f" ({onbid_status})"
    lines = [head]
    for c in picked[:2]:
        lines.append(f"- {name_of(c['raw'])[:24]} 최저 {eok(c['min_bid'])}{' ✓' if c['in_equity'] else ''}")
    lines.append("법원경매는 주1회 별도 확인")
    short = "\n".join(lines)[:200]  # 카카오 기본 텍스트 템플릿 한도
    return full, short


def kakao_access_token(rest_key: str, refresh: str, secret: str | None) -> tuple[str, bool]:
    body = {"grant_type": "refresh_token", "client_id": rest_key, "refresh_token": refresh}
    if secret:
        body["client_secret"] = secret
    req = urllib.request.Request("https://kauth.kakao.com/oauth/token",
                                 data=urllib.parse.urlencode(body).encode(), method="POST")
    with urllib.request.urlopen(req, timeout=20) as r:
        data = json.load(r)
    # 새 refresh_token이 오면 기존 토큰 만료가 1달 안쪽이라는 뜻 → 재발급 안내
    return data["access_token"], "refresh_token" in data


def kakao_send(access: str, text: str, link: str) -> None:
    tpl = {"object_type": "text", "text": text,
           "link": {"web_url": link, "mobile_web_url": link}, "button_title": "전체 보기"}
    req = urllib.request.Request("https://kapi.kakao.com/v2/api/talk/memo/default/send",
                                 data=urllib.parse.urlencode({"template_object": json.dumps(tpl, ensure_ascii=False)}).encode(),
                                 headers={"Authorization": f"Bearer {access}"}, method="POST")
    with urllib.request.urlopen(req, timeout=20) as r:
        r.read()


def load_onbid() -> tuple[list[dict], str]:
    f = DATA_DIR / "onbid" / "latest.json"
    if not f.exists():
        return [], "요청주소 미설정"
    try:
        items = json.loads(f.read_text(encoding="utf-8"))
    except ValueError:
        return [], "파일 오류"
    return items, "정상"


def main() -> int:
    today = dt.datetime.now(KST).date()
    items, status = load_onbid()
    picked = pick(items)
    full, short = build(today, picked, status)
    out = DATA_DIR / "daily" / f"auction-{today.isoformat()}.md"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(full, encoding="utf-8")
    print(short)

    key, refresh = os.environ.get("KAKAO_REST_API_KEY"), os.environ.get("KAKAO_REFRESH_TOKEN")
    if not (key and refresh):
        print("카카오 Secrets 없음: 발송 건너뜀")
        return 0
    link = f"https://github.com/{REPO}/blob/main/data/daily/{out.name}"
    try:
        access, renew = kakao_access_token(key, refresh, os.environ.get("KAKAO_CLIENT_SECRET"))
        if renew:
            short = (short[:170] + "\n⚠토큰 1달 내 만료,재발급 필요")[:200]
        kakao_send(access, short, link)
    except Exception as e:  # 실패는 Actions 실패로 드러나게 한다(토큰 값은 출력 안 함)
        print(f"카톡 발송 실패: {type(e).__name__}: {getattr(e, 'code', '')}", file=sys.stderr)
        return 1
    print("카톡 발송 완료")
    return 0


if __name__ == "__main__":
    sys.exit(main())
