"""One portable HTML report, with no external assets or requests."""
from html import escape
from analysis import facts, num


def detail(x):
    sales = " → ".join(map(str, x["sales"]))
    ratio = num(x["ratio"]) + "%" if x["ratio"] is not None else "—"
    cover = num(x["cover"]) + " дн." if x["cover"] is not None else "—"
    note = escape(x["note"]) or "Нет заметки"
    status = "now" if x["urgent"] else "later" if x["flags"] else "ok"
    label = {"now": "Сейчас", "later": "Сегодня", "ok": "В норме"}[status]
    action = escape(x.get("action", "По заданным правилам проверка не нужна."))
    return f"""<details class="{status}"><summary><b>{x['sku']}</b>
    <span>{facts(x) or 'Без сигналов'}</span><em>{label}</em></summary>
    <section><strong>{action}</strong><p>Заметка · {note}</p>
    <div class="metrics"><div>Заказы по дням<b>{sales}</b></div>
    <div>Выручка / реклама<b>{num(x['revenue'])} / {num(x['ads'])} ₽</b></div>
    <div>ДРР<b>{ratio}</b></div><div>Запас<b>{x['stock']} шт. · {cover}</b></div></div>
    </section></details>"""


def render(day, items, lead, source, text):
    active = [x for x in items if x["flags"]]
    now = sum(x["urgent"] for x in items)
    focus = [x for x in active if "low" in x["flags"]]
    scenarios = ""
    if focus:
        rows = "".join(f"""<div class="case" data-stock="{x['stock']}"
            data-total="{sum(x['sales'])}" data-n="{len(x['sales'])}">
            <b>{x['sku']}</b><span>{x['stock']} шт. на складе ·
            {num(sum(x['sales'])/len(x['sales']))} шт./день</span>
            <strong>{x['gap']} шт.</strong></div>""" for x in focus)
        scenarios = f"""<aside><div class="kicker">Сценарий · низкий запас</div>
        <h2>Если поставка через <output>{lead}</output> дн.</h2>
        <input aria-label="Дней до поставки" type="range" min="1" max="{max(14,lead)}" value="{lead}">
        <p>Сколько штук может не хватить к этой дате</p>{rows}
        <small>Средний темп за {len(items[0]['sales'])} дн. сохраняется. Ползунок меняет только этот расчёт.</small></aside>"""
    return f"""<!doctype html><html lang="ru"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
    <title>Утро магазина · {day}</title><style>{STYLE}</style>
    <main><header><div class="kicker">Утро магазина &nbsp; / &nbsp; {day}</div>
    <div class="meta">Рекомендации · {escape(source)}</div></header>
    <h1>Проверить {len(active)} из {len(items)} товаров</h1>
    <p>Сейчас — {now} &nbsp; · &nbsp; В течение дня — {len(active)-now} &nbsp; · &nbsp; Без сигналов — {len(items)-len(active)}</p>
    <article><div><h2>Что проверить</h2><p>Нажмите на артикул, чтобы увидеть расчёт и действие.</p>
    {''.join(map(detail,active)) or '<p>По заданным правилам всё в порядке.</p>'}
    <details class="other"><summary>Без сигналов · {len(items)-len(active)}</summary>
    {''.join(detail(x) for x in items if not x['flags'])}</details>
    <footer>ДРР = реклама / выручка за последний день. При нулевой выручке долю не считаем.
    Запас = остаток / средние заказы за все дни. Один заказ равен одной штуке.
    Для сравнения заказов берём среднее предыдущих дней.</footer></div>
    <div>{scenarios}<aside class="tg"><div class="kicker">Telegram · предпросмотр</div>
    <pre>{escape(text)}</pre></aside></div></article></main>
    <script>
    const slider = document.querySelector('input');
    if (slider) slider.oninput = () => {{
      document.querySelector('output').textContent = slider.value;
      for(const row of document.querySelectorAll('.case')) {{
        const d=row.dataset;
        const gap=Math.max(0, Math.ceil(d.total*slider.value/d.n)-d.stock);
        row.querySelector('strong').textContent = gap ? gap+' шт.' : 'Хватит';
      }}
    }};
    </script></html>"""


STYLE = """
*{box-sizing:border-box}body{margin:0;color:#142f38;background:#f4f6f5;font:16px/1.48 Arial,sans-serif}
main{width:min(1210px,93%);margin:32px auto}header,.case{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
header{border-bottom:1px solid #cfd9d8;padding-bottom:18px}.kicker{color:#006e64;font-size:12px;letter-spacing:1.55px;font-weight:bold;text-transform:uppercase}
h1,h2,p{margin:0}h1{font-size:clamp(28px,4.2vw,52px);letter-spacing:-.045em;line-height:1.1;margin:30px 0 10px}
h2{font-size:21px;letter-spacing:-.5px}p,small,footer,.meta{color:#51696e}.meta,small,footer{font-size:13px}
article{display:grid;grid-template-columns:1.65fr 1fr;gap:32px;margin-top:30px}
article p{font-size:14px;margin:5px 0 16px}
details,aside{background:white;border:1px solid #dfe6e4;border-radius:14px;margin-bottom:10px}
summary{display:grid;grid-template-columns:100px 1fr auto;align-items:center;padding:20px;gap:14px;cursor:pointer;list-style:none}
summary::-webkit-details-marker{display:none}summary:hover{color:#006e64}summary b{font-size:15px;overflow-wrap:anywhere}
summary b:before{content:'＋ ';color:#007a6c}details[open]>summary b:before{content:'− '}
summary span{font-size:15px}em{font:600 12px Arial;color:#8f5100;background:#fff2ce;padding:6px 10px;border-radius:16px}
.now em{color:#af361e;background:#ffe8df}.ok em{color:#006e64;background:#dcf6ec}
section{padding:0 20px 20px;font-size:15px}section strong{color:#006e64}
.metrics{display:flex;flex-wrap:wrap;gap:15px;justify-content:space-between;font-size:12px;color:#51696e}
.metrics b{display:block;color:#142f38;font-size:14px}.other{background:transparent;border:0}
.other>summary{display:block;font-weight:bold;padding:10px 0}.other>summary:after{content:'  ↕'}
aside{padding:22px;margin-bottom:16px}aside h2{margin-top:7px}input{width:100%;margin:16px 0;accent-color:#00776a;cursor:pointer}
.case{font-size:14px;border-top:1px solid #e0e6e5;padding:12px 0}.case strong{color:#ae3d22}
small,footer{display:block;margin-top:12px}.tg{background:#123640;color:white}.tg .kicker{color:#8de5cc}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.5 Arial,sans-serif;margin:16px 0 0}
@media(max-width:930px){article{grid-template-columns:1fr;gap:14px}}
@media(max-width:620px){summary{grid-template-columns:1fr auto;gap:7px;padding:14px}summary span{grid-row:2;grid-column:1/-1}section{padding:0 14px 14px}}
"""
