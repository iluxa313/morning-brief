"""Pack the dashboard with its data so out/report.html works offline."""
import json
from pathlib import Path
from string import Template

from advice import CHECKS
from analysis import AD_LIMIT, DROP, MIN_BASE, STOCK_DAYS

UI = Path(__file__).with_name("ui")


def render(day, items, lead, source, text, filename="shop.csv"):
    payload = dict(day=day, items=items, lead=lead, source=source, text=text,
                   filename=filename, checks=CHECKS, adLimit=AD_LIMIT, drop=DROP,
                   minBase=MIN_BASE, stockDays=STOCK_DAYS)
    # A note may contain a closing script tag, even in a local export.
    data = json.dumps(payload, ensure_ascii=False, allow_nan=False).replace("<", r"\u003c")

    def read(name):
        return (UI / name).read_text(encoding="utf-8")

    return Template(read("index.html")).substitute(
        data=data, style=read("style.css"), code=read("import.js") + "\n" + read("dashboard.js")
    )
