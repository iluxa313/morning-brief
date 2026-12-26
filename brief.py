"""Run from a terminal: python brief.py [shop.csv] [--open] [--send]."""
import argparse
import sys
import webbrowser
from pathlib import Path
from time import perf_counter

from advice import advise, ROOT
from analysis import analyze, digest, rank, read_shop
from delivery import send
from report import render


def main():
    parser = argparse.ArgumentParser(description="Сводка по закрытым дням магазина")
    parser.add_argument("csv", type=Path, nargs="?", default=ROOT / "shop.csv")
    parser.add_argument("--lead", type=int, default=4, help="Дней до поставки (1–90)")
    parser.add_argument("--ai", choices=("example", "live", "rules"), default="example")
    parser.add_argument("--model", default="qwen2.5:3b", help="Модель Ollama")
    parser.add_argument("--open", action="store_true", help="Открыть отчёт в браузере")
    parser.add_argument("--send", action="store_true", help="Отправить в Telegram")
    args = parser.parse_args()
    if not 1 <= args.lead <= 90:
        parser.error("--lead: от 1 до 90")
    start = perf_counter()
    day, rows = read_shop(args.csv)
    items = sorted((analyze(k, v, args.lead) for k, v in rows.items()), key=rank)
    source = advise(items, args.ai, args.model)
    text = digest(day, items, args.lead)
    out = ROOT / "out"
    out.mkdir(exist_ok=True)
    report = out / "report.html"
    report.write_text(render(day, items, args.lead, source, text, args.csv.name), encoding="utf-8")
    (out / "telegram.txt").write_text(text + "\n", encoding="utf-8")
    print(text)
    print(f"\n{source} · {(perf_counter()-start)*1000:.1f} мс · out/report.html")
    if args.open:
        webbrowser.open(report.resolve().as_uri())
    if args.send:
        mid = send(text)
        print(f"Telegram подтвердил отправку · сообщение №{mid}")
    else:
        print("Предпросмотр. Для отправки добавьте --send.")


if __name__ == "__main__":
    if sys.stdout.encoding and sys.stdout.encoding.lower() not in ("utf-8", "utf8"):
        sys.stdout.reconfigure(encoding="utf-8")
    try:
        main()
    except (OSError, ValueError, RuntimeError, EOFError) as error:
        sys.exit(f"Ошибка: {error}")
