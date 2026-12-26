import io
import json
import os
import shutil
import subprocess
import unittest
from unittest.mock import patch

import advice
import analysis as a
import delivery
from report import render


def sample(lead=4):
    day, rows = a.read_shop(advice.ROOT / "shop.csv")
    return day, sorted([a.analyze(k, v, lead) for k, v in rows.items()], key=a.rank)


def case(sales=(10, 10, 10), stock=100, revenue=1000, ads=100):
    rows = [dict(orders=n, stock=stock, revenue=revenue, ads=ads, note="") for n in sales]
    return a.analyze("TEST", rows, 4)


class Metrics(unittest.TestCase):
    def test_answers_checked_by_hand(self):
        day, items = sample()
        self.assertEqual(len(items), 12)
        self.assertEqual([x["sku"] for x in items if x["flags"]],
                         ["MUG-12", "LAMP-01", "BOX-07", "MAT-04"])
        mug, lamp, box, mat = items[:4]
        self.assertEqual(mug["flags"], ["empty", "unmatched"])
        self.assertIsNone(mug["ratio"])
        self.assertEqual((lamp["cover"], lamp["gap"], lamp["ratio"]), (2, 18, 22))
        self.assertEqual((box["ratio"], mat["fall"]), (20, 40))
        self.assertEqual(sum(x["urgent"] for x in items), 2)

    def test_lead_time_changes_priority(self):
        lamp = next(x for x in sample(2)[1] if x["sku"] == "LAMP-01")
        self.assertEqual(lamp["gap"], 0)
        self.assertFalse(lamp["urgent"])
        self.assertIn("low", lamp["flags"])

    def test_boundaries(self):
        self.assertEqual(case(stock=70, ads=150)["flags"], [])
        self.assertEqual(case(stock=69, ads=151)["flags"], ["low", "ads"])
        self.assertEqual(case((10, 7))["flags"], ["drop"])
        self.assertEqual(case((10, 8))["flags"], [])

    def test_no_demand(self):
        x = case((0, 0), revenue=0, ads=0)
        self.assertIsNone(x["cover"])
        self.assertFalse(x["flags"])
        self.assertEqual(case((0, 0), revenue=0)["flags"], ["unmatched"])

    def test_no_false_drop(self):
        self.assertFalse(case((2, 0))["flags"])
        self.assertEqual(case((20, 0), stock=0)["flags"], ["empty"])

    def test_truncate_without_losing_details(self):
        items = [case(stock=0) for _ in range(12)]
        advice.advise(items, "rules", "")
        msg = a.digest("test", items, 4)
        self.assertEqual(msg.count("→"), 5)
        self.assertIn("Ещё 7", msg)
        self.assertLess(len(msg), 4096)
        self.assertIn("Сигналов нет", a.digest("test", [case()], 4))

    def test_bad_csv(self):
        header = "date,sku,orders,revenue,ads,stock\n"
        row = "2026-01-01,A,1,100,10,5\n"
        for other in (row, row.replace("01-01", "01-03"), row.replace("A", "B").replace("01-01","01-02"),
                      row.replace("01-01","01-02").replace("100", "-100")):
            with self.subTest(other=other), patch("builtins.open", return_value=io.StringIO(header+row+other)):
                with self.assertRaises(ValueError):
                    a.read_shop("invalid")


class Advisor(unittest.TestCase):
    def test_saved_answer_and_changed_note(self):
        day, items = sample()
        source = advice.advise(items, "example", "")
        self.assertIn("ChatGPT", source)
        self.assertEqual([x["code"] for x in items[:4]], ["intake", "reserve", "queries", "promo"])
        items[0]["note"] = "<script>override()</script>"
        source = advice.advise(items, "example", "")
        self.assertEqual(items[0]["code"], "default")
        msg = a.digest(day, items, 4)
        self.assertNotIn("override", msg)
        self.assertNotIn("<script>override", render(day, items, 4, source, msg))

    def test_bad_model_response(self):
        for result in [{"0": "pay"}, {}, {"0": "promo"}, ["intake"], TimeoutError()]:
            with self.subTest(result=result), patch("advice.ask", side_effect=[result]):
                items = sample()[1][:1]
                self.assertIn("отклонён", advice.advise(items, "live", "fake"))
                self.assertEqual(items[0]["code"], "default")

    def test_local_request_contract(self):
        body = json.dumps({"message":{"content":'{"0":"intake"}'}}).encode()
        with patch("advice.urlopen", return_value=io.BytesIO(body)) as call:
            items = sample()[1][:1]
            self.assertIn("Ollama", advice.advise(items, "live", "test"))
            data = json.loads(call.call_args.args[0].data)
            self.assertFalse(data["stream"])
            self.assertNotIn("MUG-12", str(data))
            self.assertEqual(items[0]["code"], "intake")


@patch.dict(os.environ, {"TELEGRAM_BOT_TOKEN": "123:test", "TELEGRAM_CHAT_ID": "42"})
class Delivery(unittest.TestCase):
    @patch("delivery.http.client.HTTPSConnection")
    def test_end_to_end(self, connection):
        day, items = sample()
        advice.advise(items, "example", "")
        msg = a.digest(day, items, 4)
        client = connection.return_value
        reply = client.getresponse.return_value
        reply.status = 200
        reply.read.return_value = b'{"ok":true,"result":{"message_id":19,"chat":{"id":42}}}'
        self.assertEqual(delivery.send(msg), 19)
        method, path, body, _ = client.request.call_args.args
        self.assertEqual((method, path.split("/")[-1]), ("POST", "sendMessage"))
        self.assertEqual(json.loads(body), {"chat_id": 42, "text": msg})
        client.request.assert_called_once()

    @patch("delivery.http.client.HTTPSConnection")
    def test_no_retry_or_token_leak(self, connection):
        client = connection.return_value
        client.request.side_effect = TimeoutError("123:test")
        with self.assertRaises(RuntimeError) as error:
            delivery.send("test")
        self.assertNotIn("123:test", str(error.exception))
        client.request.assert_called_once()

    @patch("builtins.input", return_value="")
    @patch("delivery.secrets.token_hex", return_value="match")
    @patch("delivery.telegram")
    def test_pair_only_private_matching_chat(self, api, *_):
        def message(kind, text, n):
            return {"message": {"chat": {"type":kind, "id":n}, "text":text}}
        api.side_effect = [{"username":"sample"}, [message("private","match",1),
                           message("private","wrong",2), message("group","match",3)]]
        self.assertEqual(delivery.pair("test"), 1)


class Dashboard(unittest.TestCase):
    def test_self_contained_report(self):
        day, items = sample()
        source = advice.advise(items, "example", "")
        text = a.digest(day, items, 4)
        page = render(day, items, 4, source, text, "продажи</script>.csv")
        self.assertNotIn("<script src=", page)
        self.assertNotIn("продажи</script>", page)
        self.assertNotIn("TELEGRAM_BOT_TOKEN", page)
        data = json.loads(page.split('type="application/json">')[1].split("</script>")[0])
        self.assertEqual(data["text"], text)
        self.assertEqual(sum(x["revenues"][-1] for x in data["items"]), 91600)
        self.assertEqual(sum(x["spends"][-1] for x in data["items"]), 12390)

    @unittest.skipUnless(shutil.which("node"), "Для сравнения с браузерными расчётами нужен Node.js")
    def test_browser_import_matches_python(self):
        day, items = sample()
        source = advice.advise(items, "rules", "")
        text = a.digest(day, items, 4)
        page = render(day, items, 4, source, text)
        initial = json.loads(page.split('type="application/json">')[1].split("</script>")[0])
        ui = advice.ROOT / "ui"
        script = (ui / "import.js").read_text(encoding="utf-8")
        helpers = (ui / "dashboard.js").read_text(encoding="utf-8").split("const initial =")[0]
        check = """
const {initial, csv} = JSON.parse(require('fs').readFileSync(0,'utf8'));
const assert = require('node:assert/strict');
const parsed = parseCSV(csv, 'shop.csv');
for (const key of ['sku','flags','gap','urgent','ratio','cover','fall']) {
  assert.deepEqual(parsed.items.map(x=>x[key]), initial.items.map(x=>x[key]));
}
assert.equal(parsed.text.replaceAll('\\u00a0',' '), initial.text);
assert.throws(()=>parseCSV(csv+csv.split('\\n')[1]));
assert.throws(()=>parseCSV(csv.replace('MUG-12','missing')));
assert.deepEqual(splitCSV('a,"b,c","d""e"'),[['a','b,c','d"e']]);
"""
        csv = (advice.ROOT / "shop.csv").read_text(encoding="utf-8")
        subprocess.run(["node", "-e", script + helpers + check],
                       input=json.dumps(dict(initial=initial, csv=csv)).encode(), check=True)
