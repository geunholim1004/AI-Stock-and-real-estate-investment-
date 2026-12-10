"""경매 투자 모형 v1: 물건 선별 → 권리 1차 판정 → 예상 낙찰가 → 최대 입찰가.

입력은 법원경매 사건 요약(dict)과 지역 낙찰가율 통계(dict)다. 외부 라이브러리 없음.
이 모형은 분석 보조 도구다. 권리 판정은 등기부·매각물건명세서·현황조사서 원문 확인을 대신하지 않는다.
금액 단위는 모두 만원.
"""
from __future__ import annotations

from dataclasses import dataclass, field

# ------------------------------------------------------------------ 투자 원칙 (투자 운영 원칙 v1)
PRINCIPLES = {
    "regions": ["중랑구", "송파구", "강동구", "서초구"],
    "usages": ["아파트", "다세대", "연립주택"],
    "max_appraisal": 30000,       # 감정가 3억 이하
    "max_equity": 8000,           # 건당 자기자본 최대 8천만 (2026-12-10 결정)
    "max_holdings": 1,            # 동시 보유 1건
    "loan_ratio": 0.6,            # 가정: 낙찰가의 60% 경락잔금대출 (실제 한도는 은행·규제 확인)
    "max_fail_count_ok": 4,       # 5회 이상 유찰은 위험 신호
    "target_profit_rate": 0.15,   # 목표: 총비용 대비 15% 이상 차익(시세 대비)
}

# 사건 하나를 '제외'로 만드는 권리 신호
EXCLUDE_FLAGS = {"유치권", "법정지상권", "분묘기지권", "대지권미등기", "토지별도등기", "지분"}
# 원문 확인 전까지 '주의'로 두는 신호
CAUTION_FLAGS = {"대항력_임차인", "인수_권리", "임차권등기", "선순위_전세권", "가처분", "가등기"}


@dataclass
class Screen:
    grade: str                 # A=권리 단순(확인 후 진행) / B=주의(원문 확인 필수) / C=제외
    reasons: list[str] = field(default_factory=list)


def screen_basic(case: dict, p: dict = PRINCIPLES) -> list[str]:
    """투자 대상 조건(지역·종류·감정가)을 벗어난 이유 목록. 비어 있으면 대상."""
    out = []
    if not any(r in (case.get("sigungu") or case.get("full_addr", "")) for r in p["regions"]):
        out.append("관심 지역 아님")
    usage = case.get("usage_name", "")
    if not any(u in usage for u in p["usages"]) or any(x in usage for x in ("오피스텔", "상가", "근린")):
        out.append(f"물건 종류 제외({usage})")
    if (case.get("appraisal_price_10k") or 0) > p["max_appraisal"]:
        out.append("감정가 3억 초과")
    return out


def screen_rights(case: dict, p: dict = PRINCIPLES) -> Screen:
    """매각물건명세서 요약(rights)과 유찰 횟수로 1차 권리 등급을 매긴다."""
    rights = case.get("rights") or {}
    flags = set(rights.get("risk_flags") or [])
    text = " ".join(str(rights.get(k) or "") for k in ("assumed_rights", "spec_remark", "item_remark"))
    reasons: list[str] = []

    if rights.get("share_sale") or "지분" in text:
        flags.add("지분")
    for word in ("유치권", "법정지상권", "분묘기지권", "대지권미등기", "토지별도등기"):
        if word in text:
            flags.add(word)

    hard = sorted(flags & EXCLUDE_FLAGS)
    if hard:
        return Screen("C", [f"제외 신호: {', '.join(hard)}"])

    soft = sorted(flags & CAUTION_FLAGS)
    if soft:
        reasons.append(f"주의 신호: {', '.join(soft)}")
    if "인수" in text and "인수_권리" not in flags:
        reasons.append("명세서에 '인수' 문구 있음")
    if not rights:
        reasons.append("매각물건명세서 요약 없음 — 원문 확인 전 판단 보류")
    if (case.get("bid_count") or 0) > p["max_fail_count_ok"]:
        reasons.append(f"유찰 {case.get('bid_count')}회 — 숨은 하자·권리 문제 가능성")

    return Screen("B" if reasons else "A", reasons or ["명세서상 인수 권리 신호 없음(원문·등기부 확인 필요)"])


# ------------------------------------------------------------------ 가격 모형
def area_band(m2: float | None) -> str | None:
    if m2 is None:
        return None
    if m2 < 60:
        return "전용 60㎡ 미만"
    if m2 < 85:
        return "전용 60㎡ 이상~85㎡ 미만"
    return "전용 85㎡ 이상"


def expected_sale_rate(stats: dict, fail_count: int, area_m2: float | None = None, min_n: int = 5) -> tuple[float | None, str]:
    """지역 낙찰가율 통계에서 이 물건에 맞는 중앙 낙찰가율(%)과 근거를 고른다.

    우선순위: 같은 유찰 횟수(표본 min_n 이상) → 같은 면적대 → 지역 전체 중앙값.
    """
    for row in stats.get("by_fail_count", []):
        if row.get("fail_count") == fail_count and (row.get("n") or 0) >= min_n:
            return row["median_sale_rate"], f"같은 유찰 {fail_count}회 중앙값(n={row['n']})"
    band = area_band(area_m2)
    for row in stats.get("by_area_band", []):
        if band and row.get("band") == band and (row.get("n") or 0) >= min_n:
            return row["median_sale_rate"], f"{band} 중앙값(n={row['n']})"
    s = stats.get("summary", {})
    if s.get("median_sale_rate") is not None:
        return s["median_sale_rate"], f"지역 전체 중앙값(n={s.get('sample_count')})"
    return None, "통계 없음"


def predict_price(appraisal: float, rate_pct: float | None) -> float | None:
    return None if rate_pct is None else round(appraisal * rate_pct / 100)


@dataclass
class Costs:
    acquisition_tax_rate: float = 0.011   # 취득세 등(1주택 6억 이하 가정 1.1%) — 보유 주택 수에 따라 크게 달라짐
    legal_fee: float = 150                # 법무·등기 비용
    eviction: float = 300                 # 명도비
    repair: float = 500                   # 수리비
    holding_months: int = 6
    loan_rate: float = 0.05               # 연 이자율 가정


def max_bid(market_price: float, costs: Costs = Costs(), p: dict = PRINCIPLES) -> float:
    """시세(되팔 가격)에서 목표 이익률을 지키는 최대 입찰가를 역산한다.

    총비용 = 입찰가 × (1 + 취득세율 + 대출비율×이자율×보유개월/12) + 고정비
    조건: 시세 ≥ 총비용 × (1 + 목표이익률)
    """
    fixed = costs.legal_fee + costs.eviction + costs.repair
    var = 1 + costs.acquisition_tax_rate + p["loan_ratio"] * costs.loan_rate * costs.holding_months / 12
    bid = (market_price / (1 + p["target_profit_rate"]) - fixed) / var
    return max(0, round(bid))


def equity_needed(bid: float, costs: Costs = Costs(), p: dict = PRINCIPLES) -> float:
    """대출 후 필요한 자기자본(입찰가 잔금 + 취득세 + 고정비)."""
    return round(bid * (1 - p["loan_ratio"]) + bid * costs.acquisition_tax_rate + costs.legal_fee + costs.eviction + costs.repair)


def affordable_price(costs: Costs = Costs(), p: dict = PRINCIPLES) -> float:
    """건당 자기자본 한도로 살 수 있는 최대 낙찰가."""
    fixed = costs.legal_fee + costs.eviction + costs.repair
    return max(0, round((p["max_equity"] - fixed) / (1 - p["loan_ratio"] + costs.acquisition_tax_rate)))


def evaluate(case: dict, stats: dict, market_price: float | None, area_m2: float | None = None,
             costs: Costs = Costs(), p: dict = PRINCIPLES) -> dict:
    """한 물건의 전체 판정 결과."""
    basic = screen_basic(case, p)
    rights = screen_rights(case, p)
    rate, basis = expected_sale_rate(stats, case.get("bid_count") or 0, area_m2)
    predicted = predict_price(case.get("appraisal_price_10k") or 0, rate)
    result = {
        "case": f"{case.get('court_name')} {case.get('case_no')}",
        "target_ok": not basic,
        "target_issues": basic,
        "rights_grade": rights.grade,
        "rights_reasons": rights.reasons,
        "expected_rate_pct": rate,
        "expected_rate_basis": basis,
        "predicted_price": predicted,
    }
    if market_price:
        mb = max_bid(market_price, costs, p)
        plan = min(mb, predicted) if predicted else mb   # 실제로 낼 입찰가: 예상 낙찰가와 최대 입찰가 중 낮은 값
        eq = equity_needed(plan, costs, p)
        result.update({
            "market_price": market_price,
            "max_bid": mb,
            "planned_bid": plan,
            "equity_needed": eq,
            "equity_ok": eq <= p["max_equity"],
            "competitive": predicted is not None and mb >= predicted,
        })
    verdict = "제외"
    if not basic and rights.grade != "C":
        if market_price and not result.get("competitive"):
            verdict = "가격 안 맞음"
        elif market_price and not result.get("equity_ok"):
            verdict = "자기자본 부족"
        elif market_price:
            verdict = "검토 후보" if rights.grade == "A" else "원문 확인 후 검토"
        else:
            verdict = "시세 필요"
    result["verdict"] = verdict
    return result
