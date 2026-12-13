"""수집기 파싱·요약 단위 테스트 (네트워크 없이 실행). 실행: python3 -m unittest scripts/test_collect_public_data.py"""
import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import collect_public_data as c  # noqa: E402

XML_OK = """<?xml version="1.0" encoding="UTF-8"?>
<response><header><resultCode>000</resultCode><resultMsg>OK</resultMsg></header>
<body><items>
<item><aptNm>테스트아파트</aptNm><dealAmount>  82,500</dealAmount><umdNm>방이동</umdNm></item>
<item><aptNm>다른아파트</aptNm><dealAmount>60,000</dealAmount><umdNm>오금동</umdNm></item>
</items><numOfRows>10</numOfRows><pageNo>1</pageNo><totalCount>2</totalCount></body></response>"""

XML_AUTH_ERR = """<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg>
<returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg><returnReasonCode>30</returnReasonCode>
</cmmMsgHeader></OpenAPI_ServiceResponse>"""

JSON_ONE = '{"response":{"header":{"resultCode":"00","resultMsg":"OK"},"body":{"items":{"item":{"cltrNm":"서울특별시 중랑구 면목동 1"}},"totalCount":1}}}'


class ParseTest(unittest.TestCase):
    def test_xml_items_and_total(self):
        items, total = c.parse_response(XML_OK)
        self.assertEqual(total, 2)
        self.assertEqual(items[0]["dealAmount"], "82,500")

    def test_auth_error_raises(self):
        with self.assertRaises(c.ApiError):
            c.parse_response(XML_AUTH_ERR)

    def test_json_single_item_becomes_list(self):
        items, total = c.parse_response(JSON_ONE)
        self.assertEqual(total, 1)
        self.assertEqual(len(items), 1)

    def test_summary_median(self):
        items, _ = c.parse_response(XML_OK)
        s = c.summarize_trades(items, "dealAmount")
        self.assertEqual(s["count"], 2)
        self.assertEqual(s["median_10k"], 71250)

    def test_recent_months_crosses_year(self):
        self.assertEqual(c.recent_months(2, dt.date(2026, 1, 15)), ["202601", "202512"])

    def test_onbid_filter(self):
        items = [{"addr": "서울특별시 중랑구 면목동"}, {"addr": "부산광역시 해운대구"}]
        self.assertEqual(len(c.filter_onbid(items, ["중랑구"])), 1)


class SelfHealTest(unittest.TestCase):
    def test_key_variants_cover_encoded_and_decoded(self):
        v = c.key_variants("abc%2Bdef%3D%3D")
        self.assertIn("abc+def==", v)
        self.assertEqual(v[0], "abc%2Bdef%3D%3D")

    def test_classify_403_as_auth(self):
        import urllib.error
        e = urllib.error.HTTPError("u", 403, "Forbidden", {}, None)
        self.assertEqual(c.classify_error(e), "auth")

    def test_health_streak_counts_days_not_runs(self):
        import json, tempfile
        with tempfile.TemporaryDirectory() as d:
            c.DATA_DIR = Path(d)
            c.HEALTH.clear(); c.HEALTH["rh_trade"] = {"ok": 0, "fail": 8, "errors": {"auth": 8}}
            c.write_health(dt.date(2026, 12, 11))
            c.write_health(dt.date(2026, 12, 11))  # 같은 날 재실행
            h = c.write_health(dt.date(2026, 12, 12))
            self.assertEqual(h["sources"]["rh_trade"]["consecutive_fail_days"], 2)
            c.HEALTH["rh_trade"] = {"ok": 8, "fail": 0, "errors": {}}
            h = c.write_health(dt.date(2026, 12, 13))
            self.assertEqual(h["sources"]["rh_trade"]["consecutive_fail_days"], 0)


class HealthCheckTest(unittest.TestCase):
    def setUp(self):
        import health_check
        self.hc = health_check

    def test_first_failure_retries(self):
        h = {"sources": {"a": {"status": "ok"}, "b": {"status": "fail", "errors": {"auth": 8}, "consecutive_fail_days": 1}}}
        self.assertEqual(self.hc.judge(h)[0], "retry")

    def test_two_days_escalates(self):
        h = {"sources": {"a": {"status": "ok"}, "b": {"status": "fail", "errors": {"auth": 8}, "consecutive_fail_days": 2}}}
        self.assertEqual(self.hc.judge(h)[0], "escalate")

    def test_all_failed_escalates(self):
        h = {"sources": {"a": {"status": "fail", "errors": {"network": 1}, "consecutive_fail_days": 1}}}
        self.assertEqual(self.hc.judge(h)[0], "escalate")

    def test_ok(self):
        self.assertEqual(self.hc.judge({"sources": {"a": {"status": "ok"}}})[0], "ok")


if __name__ == "__main__":
    unittest.main()
