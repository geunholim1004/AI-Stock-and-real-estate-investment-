import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kakao_report as k  # noqa: E402


class PickTest(unittest.TestCase):
    def test_filters_region_type_price(self):
        items = [
            {"cltrNm": "서울 중랑구 면목동 다세대 2층", "apslAsesAvgAmt": "250000000", "minBidPrc": "160000000"},
            {"cltrNm": "서울 중랑구 상봉동 아파트", "apslAsesAvgAmt": "350000000"},          # 3억 초과
            {"cltrNm": "서울 송파구 가락동 다세대", "apslAsesAvgAmt": "200000000"},          # 송파 대상 동 아님
            {"cltrNm": "서울 송파구 오금동 연립", "apslAsesAvgAmt": "280000000", "minBidPrc": "224000000"},
            {"cltrNm": "서울 강동구 천호동 상가", "apslAsesAvgAmt": "100000000"},            # 종류 아님
            {"cltrNm": "경기 성남시 아파트", "apslAsesAvgAmt": "100000000"},                 # 지역 아님
        ]
        got = k.pick(items)
        self.assertEqual([k.name_of(c["raw"])[:9] for c in got], ["서울 중랑구 면목", "서울 송파구 오금"])
        self.assertTrue(got[0]["in_equity"])
        self.assertFalse(got[1]["in_equity"])

    def test_message_within_kakao_limit(self):
        items = [{"cltrNm": "서울 강동구 길동 다세대 " + "가" * 60, "apslAsesAvgAmt": "150000000", "minBidPrc": "90000000"}] * 5
        full, short = k.build(dt.date(2026, 12, 14), k.pick(items), "정상")
        self.assertLessEqual(len(short), 200)
        self.assertIn("후보 5건", short)
        self.assertIn("| 물건 |", full)

    def test_empty(self):
        full, short = k.build(dt.date(2026, 12, 14), [], "요청주소 미설정")
        self.assertIn("후보 0건 (요청주소 미설정)", short)
        self.assertIn("없습니다", full)


if __name__ == "__main__":
    unittest.main()
