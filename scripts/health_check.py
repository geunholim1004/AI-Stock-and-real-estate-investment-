#!/usr/bin/env python3
"""수집 상태(data/health.json)를 보고 사람이나 AI가 나서야 하는지 판정한다. AI를 호출하지 않는다.

출력(GITHUB_OUTPUT): status=ok|retry|escalate, summary=한 줄 요약
- retry: 오늘 실패가 있지만 처음이거나 일시적(네트워크·서버·요청 한도) → 코드가 다시 시도
- escalate: 같은 소스가 2일 연속 실패, 또는 모든 소스 실패, 또는 원인 미상 → 이슈를 열어 AI·오너에게 알림
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRANSIENT = {"network", "server", "rate_limit"}


def judge(health: dict) -> tuple[str, list[str]]:
    sources = health.get("sources", {})
    if not sources:
        return "escalate", ["수집 결과가 비어 있음"]
    notes, status = [], "ok"
    failed = {n: s for n, s in sources.items() if s["status"] == "fail"}
    if failed and len(failed) == len(sources):
        return "escalate", [f"모든 소스 실패: {', '.join(failed)}"]
    for name, s in failed.items():
        kinds = set(s.get("errors", {}))
        if s.get("consecutive_fail_days", 0) >= 2:
            status = "escalate"
            notes.append(f"{name}: {s['consecutive_fail_days']}일 연속 실패 ({', '.join(sorted(kinds))})")
        elif kinds and not kinds <= TRANSIENT | {"auth"}:
            status = "escalate"
            notes.append(f"{name}: 원인 미상 오류 ({', '.join(sorted(kinds))})")
        else:
            if status == "ok":
                status = "retry"
            notes.append(f"{name}: 오늘 실패 ({', '.join(sorted(kinds))}) — 자동 재시도 대상")
    for name, s in sources.items():
        if s["status"] == "partial":
            notes.append(f"{name}: 일부 실패 {s['fail']}건")
    return status, notes


def main() -> int:
    path = ROOT / "data" / "health.json"
    health = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    status, notes = judge(health)
    summary = " / ".join(notes) or "모든 소스 정상"
    print(f"status={status}\n{summary}")
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write(f"status={status}\nsummary={summary}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
