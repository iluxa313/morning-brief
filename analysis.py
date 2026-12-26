"""One row per closed day and SKU. Money is in whole rubles."""
import csv
import re
from collections import defaultdict
from datetime import date
from math import ceil

AD_LIMIT = 15
STOCK_DAYS = 7
DROP = 30
MIN_BASE = 5


def read_shop(path):
    groups = defaultdict(dict)
    days = set()
    with open(path, encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)
        required = "date sku orders revenue ads stock".split()
        if reader.fieldnames not in (required, required + ["note"]):
            raise ValueError("Нужны столбцы date,sku,orders,revenue,ads,stock[,note]")
        for n, row in enumerate(reader, 2):
            try:
                key = row["sku"].strip()
                day = date.fromisoformat(row["date"])
                if not re.fullmatch(r"[A-Za-z0-9_-]{1,32}", key) or day in groups[key]:
                    raise ValueError
                values = {k: int(row[k]) for k in required[2:]}
                note = (row.get("note") or "").strip()
                if None in row or len(note) > 300 or not all(0 <= v < 10**12 for v in values.values()):
                    raise ValueError
            except (TypeError, AttributeError, ValueError):
                raise ValueError(f"Строка {n}: проверьте дату, SKU, числа, заметку и дубли") from None
            days.add(day)
            groups[key][day] = dict(values, note=note)
    if len(days) not in (2, 3) or (max(days) - min(days)).days != len(days) - 1:
        raise ValueError("Нужны 2–3 последовательных закрытых дня")
    if any(set(rows) != days for rows in groups.values()):
        raise ValueError("Неполная выгрузка: проверьте даты по каждому SKU")
    return max(days).strftime("%d.%m.%Y"), {
        sku: [rows[d] for d in sorted(days)] for sku, rows in groups.items()
    }


def analyze(sku, rows, lead):
    last = rows[-1]
    sales = [r["orders"] for r in rows]
    base = sum(sales[:-1]) / (len(sales) - 1)
    units, stock = sales[-1], last["stock"]
    ad, revenue = last["ads"], last["revenue"]
    total, n = sum(sales), len(sales)
    cover = stock * n / total if total else None
    gap = max(0, ceil(total * lead / n) - stock)
    ratio = ad * 100 / revenue if revenue else None
    fall = (base - units) * 100 / base if base else None

    # Compare before rounding. A day without stock gives censored demand.
    flags = []
    if not stock:
        flags.append("empty")
    elif total and stock * n < total * max(STOCK_DAYS, lead):
        flags.append("low")
    if ad and not revenue:
        flags.append("unmatched")
    elif ad * 100 > AD_LIMIT * revenue:
        flags.append("ads")
    if (stock and rows[-2]["stock"] and base >= MIN_BASE
            and units * 100 <= base * (100 - DROP)):
        flags.append("drop")

    urgent = stock == 0 or gap > 0 or "unmatched" in flags
    return dict(sku=sku, **last, sales=sales, base=base, cover=cover, gap=gap,
                revenues=[r["revenue"] for r in rows], spends=[r["ads"] for r in rows],
                ratio=ratio, fall=fall, flags=flags, urgent=urgent)


def rank(item):
    return (not item["urgent"], item["stock"] != 0, not item["flags"],
            -item["gap"], -item["ads"], item["sku"])


def num(value):
    return f"{value:,.1f}".removesuffix(".0").replace(",", " ").replace(".", ",")


def facts(x):
    parts = []
    for flag in x["flags"]:
        if flag == "empty":
            parts.append("остаток 0 шт.")
        elif flag == "low":
            days = num(x["cover"])
            parts.append(f'{x["stock"]} шт. ≈ {days} дн.')
            if x["gap"]:
                parts.append(f'до поставки может не хватить {x["gap"]} шт.')
        elif flag == "unmatched":
            parts.append(f'реклама {num(x["ads"])} ₽ при нулевой выручке')
        elif flag == "ads":
            parts.append(f'ДРР {num(x["ratio"])}% ({num(x["ads"])} ₽)')
        elif flag == "drop":
            parts.append(f'заказы {num(x["base"])} → {x["orders"]} (−{num(x["fall"])}%)')
    return " · ".join(parts)


def digest(day, items, lead):
    active = [x for x in items if x["flags"]]
    now = sum(x["urgent"] for x in active)
    lines = [f"Магазин · итоги за {day}",
             f"Проверить {len(active)} из {len(items)} SKU · срочно {now}"]
    if not active:
        return lines[0] + f"\nВсе {len(items)} SKU проверены. Сигналов нет."
    if any(x["gap"] and x["stock"] for x in active):
        lines.append(f"Срок поставки для расчёта: {lead} дн.")
    for urgent, title in [(True, "СЕЙЧАС"), (False, "СЕГОДНЯ")]:
        block = [x for x in active[:5] if x["urgent"] == urgent]
        if block:
            lines.append("\n" + title)
        for x in block:
            lines.append(f'{x["sku"]} · {facts(x)}\n→ {x["action"]}')
    if len(active) > 5:
        lines.append(f"\nЕщё {len(active)-5} SKU в полном отчёте.")
    return "\n".join(lines)
