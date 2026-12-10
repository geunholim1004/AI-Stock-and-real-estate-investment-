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


if __name__ == "__main__":
    unittest.main()
