"""실행: python3 -m unittest scripts/auction_model/test_model.py"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import model as m  # noqa: E402

STATS = {
    "summary": {"median_sale_rate": 77.0, "sample_count": 87},
    "by_fail_count": [{"fail_count": 1, "median_sale_rate": 88.5, "n": 20},
                      {"fail_count": 2, "median_sale_rate": 76.9, "n": 26},
                      {"fail_count": 4, "median_sale_rate": 64.5, "n": 2}],
    "by_area_band": [{"band": "전용 60㎡ 미만", "median_sale_rate": 80.5, "n": 54}],
}

CLEAN = {"court_name": "서울북부지방법원", "case_no": "2026타경1", "sigungu": "중랑구", "usage_name": "다세대",
         "appraisal_price_10k": 15000, "bid_count": 2, "rights": {"risk_flags": [], "assumed_rights": None}}


class ScreenTest(unittest.TestCase):
    def test_clean_case_is_A(self):
        self.assertEqual(m.screen_rights(CLEAN).grade, "A")

    def test_tenant_with_opposing_power_is_B(self):
        case = dict(CLEAN, rights={"risk_flags": ["대항력_임차인", "임차권등기"],
                                   "assumed_rights": "대항력 있는 임차인 ... 잔액을 매수인이 인수함"})
        self.assertEqual(m.screen_rights(case).grade, "B")

    def test_share_sale_excluded(self):
        case = dict(CLEAN, rights={"share_sale": True})
        self.assertEqual(m.screen_rights(case).grade, "C")

    def test_lien_text_excluded(self):
        case = dict(CLEAN, rights={"spec_remark": "유치권 신고 있음"})
        self.assertEqual(m.screen_rights(case).grade, "C")

    def test_many_failures_flagged(self):
        case = dict(CLEAN, bid_count=7)
        self.assertEqual(m.screen_rights(case).grade, "B")

    def test_officetel_not_target(self):
        self.assertTrue(m.screen_basic(dict(CLEAN, usage_name="상가,오피스텔,근린시설")))


class PriceTest(unittest.TestCase):
    def test_rate_uses_same_fail_count(self):
        rate, basis = m.expected_sale_rate(STATS, 2)
        self.assertEqual(rate, 76.9)
        self.assertIn("유찰 2회", basis)

    def test_rate_falls_back_when_sample_small(self):
        rate, basis = m.expected_sale_rate(STATS, 4, area_m2=30)
        self.assertEqual(rate, 80.5)

    def test_max_bid_respects_target_profit(self):
        c = m.Costs()
        bid = m.max_bid(20000, c)
        total = bid * (1 + c.acquisition_tax_rate + 0.6 * c.loan_rate * c.holding_months / 12) + c.legal_fee + c.eviction + c.repair
        self.assertAlmostEqual(20000 / total, 1.15, places=2)

    def test_evaluate_candidate(self):
        r = m.evaluate(CLEAN, STATS, market_price=20000)
        self.assertEqual(r["predicted_price"], 11535)
        self.assertEqual(r["verdict"], "검토 후보")

    def test_evaluate_needs_more_equity_at_3000(self):
        # 대출 60%면 1억대 낙찰도 자기자본 3천만으로 부족하다
        p = dict(m.PRINCIPLES, max_equity=3000)
        r = m.evaluate(CLEAN, STATS, market_price=20000, p=p)
        self.assertEqual(r["verdict"], "자기자본 부족")

    def test_affordable_price(self):
        self.assertEqual(m.affordable_price(p=dict(m.PRINCIPLES, max_equity=3000)), 4988)
        self.assertEqual(m.affordable_price(), 17153)

    def test_evaluate_price_too_high(self):
        r = m.evaluate(CLEAN, STATS, market_price=12000)
        self.assertEqual(r["verdict"], "가격 안 맞음")


if __name__ == "__main__":
    unittest.main()
