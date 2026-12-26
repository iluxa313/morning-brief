'use strict';
// An uploaded file never leaves the tab. Reuse thresholds and advice from Python.
function splitCSV(text) {
  const rows = [];
  let row = [],
    field = '',
    quoted = false,
    closed = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === ',' || c === '\n' || c === '\r') {
      row.push(field);
      field = '';
      closed = false;
      if (c !== ',') {
        if (row.length > 1 || row[0]) rows.push(row);
        row = [];
        if (c === '\r' && text[i + 1] === '\n') i++;
      }
    } else if (c === '"' && !field && !closed) quoted = true;
    else if (c === '"' || closed) throw Error('Проверьте кавычки в CSV.');
    else field += c;
  }
  if (quoted) throw Error('В файле есть незакрытая кавычка.');
  if (row.length || field || closed) rows.push([...row, field]);
  return rows;
}
function parseCSV(input, filename) {
  const rows = splitCSV(input.replace(/^\uFEFF/, ''));
  const header = rows.shift() || [],
    fields = 'date,sku,orders,revenue,ads,stock';
  if (![fields, fields + ',note'].includes(header.join(',')) || ![6, 7].includes(header.length))
    throw Error('Нужны столбцы ' + fields + ' и необязательный note. Разделитель — запятая.');
  const groups = new Map(),
    dates = new Set();
  for (const [i, row] of rows.entries()) {
    const [day, sku, ...rest] = row.map((s) => s.trim());
    const time = Date.parse(day + 'T00:00:00Z'),
      values = rest.slice(0, 4);
    if (
      row.length !== header.length ||
      !Number.isFinite(time) ||
      new Date(time).toISOString().slice(0, 10) !== day ||
      !/^[a-zA-Z0-9_-]{1,32}$/.test(sku) ||
      values.some((v) => !/^\d{1,12}$/.test(v)) ||
      (rest[4] || '').length > 300 ||
      groups.get(sku)?.has(day)
    )
      throw Error(`Строка ${i + 2}. Проверьте дату, SKU, числа, заметку и дубли.`);
    if (!groups.has(sku)) groups.set(sku, new Map());
    dates.add(day);
    groups
      .get(sku)
      .set(day, { orders: +rest[0], revenue: +rest[1], ads: +rest[2], stock: +rest[3], note: rest[4] || '' });
  }
  const sorted = [...dates].sort();
  if (
    ![2, 3].includes(dates.size) ||
    Date.parse(sorted.at(-1)) - Date.parse(sorted[0]) !== (dates.size - 1) * 864e5
  )
    throw Error('Нужны 2–3 последовательных закрытых дня.');
  if (groups.size > 500) throw Error('В браузере можно разобрать до 500 товаров.');
  const items = Array.from(groups, ([sku, records]) => {
    if (records.size !== dates.size) throw Error('Неполная история для ' + sku + '.');
    return classify(
      sku,
      sorted.map((d) => records.get(d)),
    );
  });
  const priority = (x) => [+!x.urgent, +(x.stock !== 0), +!x.flags.length, -x.gap, -x.ads];
  items.sort((a, b) => {
    const l = priority(a),
      r = priority(b);
    for (let i = 0; i < l.length; i++) if (l[i] !== r[i]) return l[i] - r[i];
    return a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0;
  });
  const report = {
    day: sorted.at(-1).split('-').reverse().join('.'),
    items,
    lead: initial.lead,
    filename,
    source: 'Правила · локальный CSV',
  };
  return { ...report, text: summary(report) };
}
function classify(sku, rows) {
  const last = rows.at(-1),
    { orders, ads, stock, revenue } = last;
  const sales = rows.map((r) => r.orders),
    n = rows.length,
    total = sales.reduce((s, v) => s + v, 0);
  const base = (total - orders) / (n - 1),
    fall = base ? ((base - orders) * 100) / base : null;
  const ratio = revenue ? (ads * 100) / revenue : null,
    cover = total ? (stock * n) / total : null;
  const gap = Math.max(0, Math.ceil((total * initial.lead) / n) - stock),
    flags = [];
  if (!stock) flags.push('empty');
  else if (total && cover < Math.max(initial.stockDays, initial.lead)) flags.push('low');
  if (ads && !revenue) flags.push('unmatched');
  else if (ads * 100 > initial.adLimit * revenue) flags.push('ads');
  if (stock && rows.at(-2).stock && base >= initial.minBase && orders * 100 <= base * (100 - initial.drop))
    flags.push('drop');
  const urgent = !stock || gap > 0 || flags.includes('unmatched');
  const extra = {
    unmatched: 'Сверьте списания за рекламу.',
    ads: 'Проверьте лимит рекламы.',
    drop: 'Сверьте показы карточки.',
  };
  const action = flags.map((f, i) => (i ? extra[f] : initial.checks[f].default)).join(' ');
  return {
    ...last,
    sku,
    sales,
    revenues: rows.map((r) => r.revenue),
    spends: rows.map((r) => r.ads),
    gap,
    ratio,
    cover,
    base,
    fall,
    flags,
    urgent,
    action,
  };
}
function summary(report) {
  const active = report.items.filter((x) => x.flags.length);
  const lines = ['Магазин · итоги за ' + report.day];
  if (!active.length) return lines[0] + `\nВсе ${report.items.length} SKU проверены. Сигналов нет.`;
  lines.push(
    `Проверить ${active.length} из ${report.items.length} SKU · срочно ${active.filter((x) => x.urgent).length}`,
  );
  if (active.some((x) => x.stock && x.gap)) lines.push(`Срок поставки для расчёта: ${report.lead} дн.`);
  let group = '';
  active.slice(0, 5).forEach((x) => {
    const next = x.urgent ? 'СЕЙЧАС' : 'СЕГОДНЯ';
    if (group !== next) lines.push('\n' + next);
    group = next;
    const desc = {
      empty: 'остаток 0 шт.',
      low:
        `${x.stock} шт. ≈ ${fmt(x.cover)} дн.` +
        (x.gap ? ` · до поставки может не хватить ${x.gap} шт.` : ''),
      unmatched: `реклама ${money(x.ads)} при нулевой выручке`,
      ads: `ДРР ${pct(x.ratio)} (${money(x.ads)})`,
      drop: `заказы ${fmt(x.base)} → ${x.orders} (−${pct(x.fall)})`,
    };
    lines.push(x.sku + ' · ' + x.flags.map((f) => desc[f]).join(' · ') + '\n→ ' + x.action);
  });
  if (active.length > 5) lines.push(`\nЕщё ${active.length - 5} SKU в полном отчёте.`);
  return lines.join('\n');
}
function upload() {
  openDialog(
    'Загрузить CSV',
    `<input type="file" id="file" accept=".csv,text/csv" hidden>
    <button class="drop">${icon('upload')}Выберите файл<span>или перетащите CSV сюда</span></button>
    <p role="alert" class="error"></p><h3>Данные за 2–3 дня</h3>
    <p>Одна строка на каждый товар за день. Кодировка UTF-8, разделитель — запятая. До 500 товаров, 1 МБ.</p>
    <p>Данные обрабатываются в браузере по правилам. При обновлении страницы откроется исходный отчёт.</p>
    <div class="inline"><button id="template" class="outline">${icon('download')}Скачать пример CSV</button></div>`,
  );
  const drop = $('.drop'),
    input = $('#file');
  async function load(file) {
    if (!file) return;
    try {
      if (file.size > 1048576) throw Error('Файл больше 1 МБ.');
      const raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      const next = parseCSV(raw, file.name);
      if (!modal.open || !input.isConnected) return;
      data = next;
      render();
      modal.close();
    } catch (error) {
      if (input.isConnected)
        $('.error').textContent =
          error instanceof TypeError ? 'Проверьте кодировку и формат файла.' : error.message;
    }
  }
  drop.onclick = () => input.click();
  input.onchange = () => {
    load(input.files[0]);
    input.value = '';
  };
  drop.ondragover = (e) => {
    e.preventDefault();
    drop.classList.add('over');
  };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    load(e.dataTransfer.files[0]);
  };
  $('#template').onclick = () =>
    download(
      'example.csv',
      'date,sku,orders,revenue,ads,stock,note\n2026-12-22,LAMP-01,8,12000,900,28,\n2026-12-23,LAMP-01,10,15000,3300,18,\n',
    );
}
