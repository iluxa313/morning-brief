const $ = (selector) => document.querySelector(selector);
const icon = (id) => `<svg aria-hidden="true" class="ico"><use href="#i-${id}"/></svg>`;
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1, useGrouping: 'always' });
const fmt = (n) => (n == null ? '—' : nf.format(n));
const money = (n) => fmt(n) + ' ₽';
const pct = (n) => (n == null ? '—' : fmt(n) + '%');
const initial = JSON.parse($('#data').textContent);
let data = initial,
  filter = 'all',
  page = 'home',
  sortKey = '',
  dir = 1,
  selected;
const names = new Map(
  Object.entries({
    'MUG-12': 'Кружка',
    'LAMP-01': 'Настольная лампа',
    'BOX-07': 'Органайзер',
    'MAT-04': 'Коврик',
    'SOAP-05': 'Мыло',
    'VASE-02': 'Ваза',
    'TRAY-06': 'Поднос',
    'CANDLE-09': 'Свеча',
    'BOWL-11': 'Миска',
    'CLOCK-08': 'Часы',
    'TOWEL-10': 'Полотенце',
    'HOOK-03': 'Крючок',
  }),
);
const title = (x) => names.get(x.sku) || x.sku;
const state = (x) => (x.urgent ? 'now' : x.flags.length ? 'later' : 'ok');
const tag = (x) =>
  `<span class="tag ${state(x)}">${{ now: 'Срочно', later: 'Сегодня', ok: 'В норме' }[state(x)]}</span>`;
const dates = () => {
  const end = Date.parse(data.day.split('.').reverse().join('-') + 'T00:00:00Z');
  return data.items[0].sales.map((_, i, a) => new Date(end - (a.length - 1 - i) * 864e5));
};
const dateLabel = (d) =>
  d.toLocaleDateString('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'short' }).replace(/\.$/, '');
const plural = (n, words) => words[new Intl.PluralRules('ru').select(n)] || words.many;
const units = (n) => plural(n, { one: 'товар', few: 'товара', many: 'товаров' });
const days = (n) => plural(n, { one: 'день', few: 'дня', many: 'дней' });

// Small original product illustrations for the example assortment.
const art = new Map([
  [
    'SOAP-05',
    [
      '#f6e5ec',
      '#f5b5c3',
      '#c66b88',
      '<rect x="11" y="24" width="42" height="25" rx="10" transform="rotate(-16 32 36)"/><rect x="10" y="19" width="42" height="23" rx="10" fill="#fcc5d2" transform="rotate(-16 31 30)"/><ellipse cx="30" cy="31" rx="10" ry="5" transform="rotate(-16 30 31)" stroke="#d3889e" fill="none" stroke-width="2"/>',
    ],
  ],
  [
    'VASE-02',
    [
      '#e8e5fa',
      '#afa2e0',
      '#6953a0',
      '<path d="M24 13h16q-5 10 5 17 10 10-2 22-10 4-22 0-12-12-2-22 10-7 5-17Z"/><ellipse cx="32" cy="13" rx="8" ry="2.6" fill="#584782"/><path d="M25 29q-9 10-3 17" stroke="white" opacity=".45" stroke-width="3" fill="none"/>',
    ],
  ],
  [
    'TRAY-06',
    [
      '#eee6dd',
      '#d8b484',
      '#915e3c',
      '<path d="M5 31 39 18 59 29 59 35 25 49 5 38Z"/><path d="M5 31 39 18 59 29 25 43Z" fill="#e1c49b"/><path d="M12 31 39 21 52 29 25 40Z" fill="#b38b63"/><path d="M14 32 39 23 50 30 25 40Z" fill="#d0a276"/>',
    ],
  ],
  [
    'CANDLE-09',
    [
      '#faeaca',
      '#fff9da',
      '#daa56c',
      '<path d="M16 28v21q15 9 32 0V28Z"/><ellipse cx="32" cy="28" rx="16" ry="4.8" fill="#fffdf5"/><path d="M32 29v-7" stroke="#75543e" stroke-width="2"/><path d="M32 24Q22 21 33 8Q42 22 32 24Z" fill="#fa9a26"/><path d="M32 24Q28 21 33 16Q36 23 32 24Z" fill="#fffce1"/>',
    ],
  ],
  [
    'BOWL-11',
    [
      '#e0eaf2',
      '#99bdd8',
      '#57789d',
      '<path d="M8 26q3 25 24 25t24-25Z"/><ellipse cx="32" cy="26" rx="24" ry="8" fill="#e3f5ff"/><ellipse cx="32" cy="26" rx="21" ry="6" fill="#a2c6e1"/><path d="M12 37q20 10 40 0" fill="none" stroke="#def4ff" stroke-width="2"/>',
    ],
  ],
  [
    'CLOCK-08',
    [
      '#e3ede8',
      '#629883',
      '#2d584f',
      '<circle cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="18" fill="#fcfcf6"/><path d="M32 17v2m0 26v2M17 32h2m26 0h2M24 27l8 5 7-10" fill="none" stroke="#315951" stroke-linecap="round" stroke-width="2.5"/><circle cx="32" cy="32" r="2" fill="#e2895b"/>',
    ],
  ],
  [
    'TOWEL-10',
    [
      '#eee8df',
      '#ffc690',
      '#c59169',
      '<rect x="10" y="35" rx="5" width="44" height="14"/><rect x="11" y="24" rx="5" width="42" height="13" fill="#f3d9bb"/><rect x="13" y="14" rx="5" width="38" height="12"/><path d="M20 14v12m0 0v11m0 0v12M25 14v12m0 0v11m0 0v12" fill="none" stroke="#fff" opacity=".55" stroke-width="2"/>',
    ],
  ],
  [
    'HOOK-03',
    [
      '#e8ecf4',
      '#9aaac3',
      '#344765',
      '<rect x="18" y="11" width="28" height="36" rx="8"/><circle cx="32" cy="19" r="2.7" fill="#dae4fa"/><path d="M32 30v15c0 12 20 10 20-5" stroke="#20324a" fill="none" stroke-width="5.5" stroke-linecap="round"/>',
    ],
  ],

  [
    'MUG-12',
    [
      '#f5e9dd',
      '#ebad75',
      '#a95730',
      '<path d="M43 23C63 17 61 46 40 43" fill="none" stroke="#b36139" stroke-width="6"/><path d="M12 19h34l-2 26q-1 8-15 8T14 45Z"/><ellipse cx="29" cy="19" rx="17" ry="5.8" fill="#ffcd9a"/><ellipse cx="29" cy="19" rx="14.8" ry="4.3" fill="#89452c"/><path d="M17 25l2 19" stroke="#ffdfad" stroke-width="2.5" opacity=".55"/>',
    ],
  ],
  [
    'LAMP-01',
    [
      '#e4edfc',
      '#86afe9',
      '#25447c',
      '<ellipse cx="37" cy="52" rx="15" ry="4"/><path d="M37 50L48 25 32 14" stroke="#395c91" stroke-width="4" fill="none"/><circle cx="48" cy="25" r="3.5" fill="#769cd1"/><circle cx="21" cy="29" r="6" fill="#fff5c3"/><g transform="rotate(32 24 22)"><rect x="20" y="6" width="9" height="10" rx="3"/><path d="M9 29Q10 11 24 11T39 29Z"/><ellipse cx="24" cy="29" rx="15" ry="3" fill="#fff7d7"/></g>',
    ],
  ],
  [
    'BOX-07',
    [
      '#f6eddc',
      '#ebc792',
      '#b78a56',
      '<path d="M8 23 39 18 56 24 54 48 25 54 10 46Z"/><path d="m8 23 31-6 17 7-31 6Z" fill="#f3d9ac"/><path d="m13 23 26-4 12 5-26 4Z" fill="#987448"/><path d="M8 23 25 30 25 54 10 46" fill="#c69d69"/><path d="M25 30 56 24 54 48 25 54" fill="#ddb478"/><path d="m26 35 29-6m-29 11 29-6m-29 11 29-6m-29 11 29-6" stroke="#af7945" opacity=".47"/><rect x="35" y="33" width="11" height="5" rx="2" fill="#67431d" transform="rotate(-10 35 33)"/>',
    ],
  ],
  [
    'MAT-04',
    [
      '#e2efe9',
      '#94bfaa',
      '#376e61',
      '<path d="m7 39 31-16 20 12-29 18Z" fill="#80aa98"/><path d="m9 39 20 13 29-17v3L29 56 9 43Z" fill="#4a8272"/><path d="m11 35 28-17c8-4 16 11 9 16L20 50Z"/><ellipse cx="16" cy="43" rx="7.5" ry="9" fill="#639985" transform="rotate(-30 16 43)"/><ellipse cx="16" cy="43" rx="5" ry="6.5" fill="none" stroke="#bfddc6" stroke-width="1.5" transform="rotate(-30 16 43)"/><path d="m14 43q3-5 5 1" stroke="#c7ead4" stroke-width="1.6" fill="none"/>',
    ],
  ],
]);
let serial = 0;
function product(x) {
  let picture = icon('box');
  if (art.has(x.sku)) {
    const [bg, light, dark, shape] = art.get(x.sku),
      id = 'fill' + serial++;
    picture = `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${id}" x2="95%" y2="35%"><stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>
    <rect width="64" height="64" fill="${bg}"/><ellipse cx="33" cy="53" rx="21" ry="4" fill="#101426" opacity=".09"/><g fill="url(#${id})">${shape}</g></svg>`;
  }
  return `<span class="product"><span class="pic">${picture}</span><span><b>${esc(title(x))}</b>${names.has(x.sku) ? `<small>${esc(x.sku)}</small>` : ''}</span></span>`;
}
function spark(values, index, name, format) {
  if (values.includes(null)) return '';
  const low = Math.min(...values),
    range = Math.max(...values) - low;
  const pts = values.map((v, i) => [
    (i * 88) / (values.length - 1),
    range ? 34 - (28 * (v - low)) / range : 20,
  ]);
  const path = 'M' + pts.map((p) => p.join(' ')).join(' L');
  const label = dates()
    .map((d, i) => dateLabel(d) + ' · ' + format(values[i]))
    .join(' / ');
  return `<svg class="spark" viewBox="-4 0 96 44" role="img" aria-label="${name} · ${label}"><title>${label}</title>
   <defs><linearGradient id="s${index}" x2="0" y2="1"><stop stop-color="var(--accent)" stop-opacity=".21"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
   <path fill="url(#s${index})" d="${path} V44H0Z"/><path fill="none" d="${path}" stroke="var(--accent)" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"/>
   ${pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.3" fill="var(--accent)" stroke="var(--paper)" stroke-width="1.4"/>`).join('')}</svg>`;
}
function metrics() {
  const sum = (k) => dates().map((_, i) => data.items.reduce((a, x) => a + x[k][i], 0));
  const revenue = sum('revenues'),
    ads = sum('spends');
  const values = [
    ['Выручка', 'wallet', '#6252ef', revenue, money],
    ['Заказы', 'bag', '#278adf', sum('sales'), fmt],
    ['Реклама', 'ad', '#e2802f', ads, money],
    ['ДРР', 'pct', '#0d9e85', ads.map((v, i) => (revenue[i] ? (100 * v) / revenue[i] : null)), pct],
  ];
  $('#metrics').innerHTML = values
    .map(([name, id, color, a, format], i) => {
      const cur = a.at(-1),
        prev = a.at(-2),
        label = format(cur);
      const diff =
        cur == null || prev == null ? null : i === 3 ? cur - prev : prev ? ((cur - prev) * 100) / prev : null;
      const change =
        diff === null
          ? 'Нет базы'
          : diff === 0
            ? 'Без изменений'
            : (diff > 0 ? '↗ ' : '↘ ') + fmt(Math.abs(diff)) + (i === 3 ? ' п. п.' : '%');
      const tone = diff && i < 2 ? (diff > 0 ? 'good' : 'bad') : '';
      return `<article class="metric" style="--accent:${color}">
      <div class="metricHead"><i>${icon(id)}</i>${name}</div>
      <div class="value">${label}${label.length < 10 ? spark(a, i, name, format) : ''}</div>
      <div class="label"><span class="change ${tone}">${change}</span><span>к ${dateLabel(dates().at(-2))}</span></div></article>`;
    })
    .join('');
}
function signal(x) {
  const details = {
    empty: ['Нет в наличии', x.ads ? 'Реклама · ' + money(x.ads) : 'Остаток 0 шт.'],
    low: [
      `Запас на ${fmt(x.cover)} ${days(x.cover)}`,
      x.flags.includes('ads') ? 'ДРР ' + pct(x.ratio) : `Осталось ${fmt(x.stock)} шт.`,
    ],
    unmatched: ['Реклама без выручки', money(x.ads) + ' за день'],
    ads: ['Высокая ДРР', `${pct(x.ratio)} при пороге ${initial.adLimit}%`],
    drop: ['Заказы снизились на ' + pct(x.fall), `${fmt(x.base)} → ${fmt(x.orders)} за день`],
  };
  return details[x.flags[0]] || ['Без сигналов', ''];
}
function queue() {
  const active = data.items.filter((x) => x.flags.length);
  const rows = active.filter((x) => filter === 'all' || state(x) === filter);
  $('#count').textContent = rows.length;
  document
    .querySelectorAll('[data-filter]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === filter)));
  $('#attentionList').innerHTML =
    rows
      .map((x) => {
        const [main, sub] = signal(x);
        return `<button type="button" class="row" data-sku="${esc(x.sku)}">${product(x)}<span class="desc"><b>${main}</b><small>${sub}</small></span>${tag(x)}${icon('next')}</button>`;
      })
      .join('') || '<p class="empty">Нет товаров с таким приоритетом</p>';
}
function forecast(sku) {
  const choices = data.items.filter((x) => x.sales.some(Boolean));
  if (!choices.length) {
    $('#forecast').innerHTML = '<p class="empty">Для прогноза нужны продажи хотя бы за один день.</p>';
    return;
  }
  selected = choices.find((x) => x.sku === sku) || choices.find((x) => x.flags.includes('low')) || choices[0];
  $('#forecast').innerHTML =
    `<select id="choice" aria-label="Товар для прогноза">${choices.map((x) => `<option value="${esc(x.sku)}" ${selected === x ? 'selected' : ''}>${esc(title(x))}${names.has(x.sku) ? ' · ' + esc(x.sku) : ''}</option>`).join('')}</select>
    <label class="fhead" for="lead">До поставки <output id="delay"></output></label>
    <input id="lead" type="range" min="1" max="${Math.max(data.lead, 14)}" value="${data.lead}">
    <div class="legend"><i>Остаток</i><i>Дефицит</i></div>
    <div id="chart"></div><div class="result" aria-live="polite"></div>`;
  $('#choice').onchange = (e) => {
    selected = choices.find((x) => x.sku === e.target.value);
    plot();
  };
  $('#lead').oninput = plot;
  plot();
}
function plot() {
  const x = selected,
    slider = $('#lead'),
    lead = Number(slider.value),
    total = x.sales.reduce((s, n) => s + n, 0),
    n = x.sales.length;
  $('#delay').textContent = lead + ' ' + days(lead);
  slider.style.setProperty('--progress', (100 * (lead - 1)) / (slider.max - 1) + '%');
  const stockAt = (t) => x.stock - Math.ceil((total * t) / n);
  const gap = Math.max(0, -stockAt(lead)),
    end = Math.max(lead, 5);
  const ticks = Array.from({ length: Math.min(end, 6) + 1 }, (_, i) =>
    Math.round((i * end) / Math.min(end, 6)),
  );
  const max = Math.max(x.stock, 1),
    min = Math.min(0, stockAt(end)),
    scale = 93 / (max - min);
  const zero = 19 + max * scale,
    step = 320 / ticks.length;
  const bars = ticks
    .map((t, i) => {
      const v = stockAt(t),
        center = (i + 0.5) * step,
        h = Math.abs(v * scale),
        w = step * 0.6;
      const y = zero - Math.max(0, v * scale),
        color = v >= 0 ? '#7666ef' : '#fa907e';
      return `<g opacity="${t > lead ? 0.37 : 1}"><rect x="${center - w / 2}" y="${y}" rx="4" width="${w}" height="${Math.max(1.7, h)}" fill="${color}"/>
      <text x="${center}" y="${v >= 0 ? y - 6 : zero + h + 13}" fill="var(--ink)" font-size="${String(v).length > 6 ? 8 : 12}" font-weight="550">${fmt(v)}</text>
      <text x="${center}" y="148" fill="${t === lead ? 'var(--brand)' : 'var(--muted)'}" font-size="11.5" font-weight="${t === lead ? 700 : 400}">${t ? '+' + t + ' дн.' : 'Сейчас'}</text></g>`;
    })
    .join('');
  $('#chart').innerHTML =
    `<svg viewBox="0 0 320 155" text-anchor="middle" role="img" aria-label="Остаток через ${lead} дн. с учётом дефицита, шт. ${stockAt(lead)}">
   <path d="M0 ${zero}H320" stroke="var(--faint)" opacity=".55" stroke-dasharray="4 3"/>${bars}</svg>`;
  $('.result').innerHTML =
    `<b>${gap ? `Может не хватить <em>${fmt(gap)} шт.</em>` : `<em class="safe">Запаса хватит</em> · останется ${fmt(stockAt(lead))} шт.`}</b>${fmt(x.stock)} шт. на складе · ${fmt(total / n)} шт. в день`;
}

function catalog() {
  const q = $('#query').value.toLowerCase().trim();
  const rows = data.items.filter((x) => (title(x) + ' ' + x.sku).toLowerCase().includes(q));
  const columns = [
    ['sku', 'Товар'],
    ['orders', 'Заказы'],
    ['revenue', 'Выручка'],
    ['ads', 'Реклама'],
    ['ratio', 'ДРР'],
    ['stock', 'Остаток'],
    ['priority', 'Статус'],
  ];
  const value = (x) => (sortKey === 'priority' ? ['now', 'later', 'ok'].indexOf(state(x)) : x[sortKey]);
  if (sortKey)
    rows.sort((a, b) => {
      const x = value(a),
        y = value(b);
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      return dir * (sortKey === 'sku' ? title(a).localeCompare(title(b), 'ru') : x - y);
    });
  $('#total').textContent = rows.length;
  $('#stockTable').innerHTML = rows.length
    ? `<div class="scroll"><table><thead><tr>${columns.map(([key, label]) => `<th aria-sort="${key === sortKey ? (dir === 1 ? 'ascending' : 'descending') : 'none'}"><button data-sort="${key}">${label} ${key === sortKey ? (dir === 1 ? '↑' : '↓') : '↕'}</button></th>`).join('')}</tr></thead>
  <tbody>${rows.map((x) => `<tr data-sku="${esc(x.sku)}"><td><button>${product(x)}</button></td><td>${fmt(x.orders)}</td><td>${money(x.revenue)}</td><td>${money(x.ads)}</td><td>${pct(x.ratio)}</td><td>${fmt(x.stock)} шт.</td><td>${tag(x)}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="empty">Ничего не найдено. Измените запрос.</p>';
}
function show(next) {
  page = next;
  document
    .querySelectorAll('[data-page]')
    .forEach((b) =>
      b.dataset.page === page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'),
    );
  $('#catalog').hidden = page !== 'catalog';
  $('#home').hidden = page !== 'home';
  $('h1').textContent = page === 'home' ? 'Утренняя сводка' : 'Товары магазина';
  if (page === 'catalog') catalog();
}
function render() {
  const n = data.items.length;
  const day = dates()
    .at(-1)
    .toLocaleDateString('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })
    .replace(/\sг\.$/, '');
  $('#metadata').innerHTML =
    icon('day') + esc(day) + `<i></i>${n} ${units(n)}<i></i><span>${esc(data.filename)}</span>`;
  $('#source').innerHTML = icon('star') + 'Рекомендации · ' + esc(data.source);
  $('#reset').hidden = data === initial;
  $('#query').value = '';
  filter = 'all';
  sortKey = '';
  metrics();
  queue();
  forecast();
  show('home');
}
const modal = $('dialog');
function openDialog(heading, body) {
  $('#modalHeading').textContent = heading;
  $('#body').innerHTML = body;
  modal.showModal();
  modal.scrollTop = 0;
}
function detail(sku) {
  const x = data.items.find((x) => x.sku === sku);
  const flags = {
    low: 'Низкий запас',
    empty: 'Нет на складе',
    unmatched: 'Реклама без выручки',
    ads: 'Высокая ДРР',
    drop: 'Снижение заказов',
  };
  const advice = x.action || 'По текущим правилам проверка не нужна.';
  openDialog(
    'Детали товара',
    `<div class="inline">${product(x)}${tag(x)}</div>
   <div class="advice"><h3>${icon('star')}${x.flags.map((k) => flags[k]).join(' · ') || 'Без сигналов'}</h3><p>${esc(advice)}</p></div>
   <div class="scroll"><table><thead><tr><th>Дата</th><th>Заказы</th><th>Выручка</th><th>Реклама</th></tr></thead>
   <tbody>${dates()
     .map(
       (d, i) =>
         `<tr><td>${dateLabel(d)}</td><td>${fmt(x.sales[i])}</td><td>${money(x.revenues[i])}</td><td>${money(x.spends[i])}</td></tr>`,
     )
     .join('')}</tbody></table></div>
   <h3>Запас и реклама</h3><p>Остаток ${fmt(x.stock)} шт. · ${x.cover === null ? 'нет продаж для прогноза' : fmt(x.cover) + ' дн. продаж'} · ДРР ${pct(x.ratio)}</p>
   ${x.note ? `<div class="note"><h3>Заметка менеджера</h3><p>${esc(x.note)}</p></div>` : ''}
   ${x.cover !== null ? `<div class="inline"><button class="primary" id="inspect">Прогноз запаса ${icon('arrow')}</button></div>` : ''}`,
  );
  if ($('#inspect'))
    $('#inspect').onclick = () => {
      modal.close();
      show('home');
      forecast(sku);
      $('#choice').focus();
    };
}
function download(name, text) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function telegram() {
  const url = 'https://github.com/iluxa313/morning-brief';
  openDialog(
    'Сводка в Telegram',
    `<pre tabindex="0">${esc(data.text)}</pre>
   <p>Кнопка «Выбрать чат» откроет Telegram со сводкой и ссылкой на проект. Отправку подтверждаете вы. Для текста без ссылки используйте копирование.</p>
   <div class="inline"><button id="copy" class="outline">${icon('copy')}Копировать</button>
   <a class="primary" href="https://t.me/share/url?url=${encodeURIComponent(url)}&amp;text=${encodeURIComponent(data.text)}" target="_blank" rel="noopener noreferrer">${icon('send')}Выбрать чат</a></div>`,
  );
  $('#copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(data.text);
      $('#copy').textContent = 'Скопировано';
    } catch {
      const range = document.createRange();
      range.selectNodeContents($('pre'));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      $('#copy').textContent = document.execCommand('copy') ? 'Скопировано' : 'Скопируйте выделенное';
    }
  };
}
function rules() {
  openDialog(
    'Правила анализа',
    `<h3>Срочно</h3><p>Закончился товар, до поставки может не хватить запаса или есть реклама при нулевой выручке. Срок поставки для сводки — ${data.lead} дн.</p>
  <h3>Проверить сегодня</h3><p>Запас меньше ${initial.stockDays} дней, ДРР выше ${initial.adLimit}% или заказы снизились минимум на ${initial.drop}% от среднего за предыдущие дни. Падение учитывается при базе от ${initial.minBase} заказов и ненулевом остатке на двух последних закрытиях.</p>
  <h3>Доля рекламных расходов</h3><p>Расходы на рекламу делятся на выручку. При нулевой выручке доля не определяется. В показателях магазина сравниваются два последних дня.</p>
  <h3>Как считаются рекомендации</h3><p>${esc(data.source)}. Расчёты выполняются по правилам. При загрузке нового CSV в браузере используются базовые подсказки. Для разбора заметок через Ollama запустите Python с параметром --ai live.</p>`,
  );
}
function explain() {
  openDialog(
    'Прогноз запаса',
    '<h3>Сколько потребуется до поставки</h3><p>Среднее число заказов за все дни умножаем на срок поставки и округляем вверх. Из остатка вычитаем полученное количество. Один заказ соответствует одной штуке.</p><h3>Как читать график</h3><p>Отрицательные значения показывают возможный дефицит. Бледные столбцы — сценарий дальнейшей задержки. Ползунок меняет прогноз только здесь. Сводка и приоритеты остаются исходными.</p>',
  );
}
document.querySelectorAll('[data-icon]').forEach((i) => (i.outerHTML = icon(i.dataset.icon)));
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-sku],[data-page],[data-filter],[data-sort]');
  if (!t) return;
  const d = t.dataset;
  if (d.sku) detail(d.sku);
  if (d.page) show(d.page);
  if (d.filter) {
    filter = d.filter;
    queue();
  }
  if (d.sort) {
    dir = sortKey === d.sort ? -dir : 1;
    sortKey = d.sort;
    catalog();
    $('[data-sort="' + sortKey + '"]').focus();
  }
});
$('#logo').onclick = () => show('home');
$('#allProducts').onclick = () => {
  show('catalog');
  $('#query').focus();
};
$('#query').oninput = catalog;
$('#close').onclick = () => modal.close();
modal.onclick = (e) => {
  if (e.target === modal) {
    const r = modal.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) modal.close();
  }
};
$('#theme').onclick = () => {
  $('#theme').innerHTML = icon(document.documentElement.classList.toggle('dark') ? 'sun' : 'moon');
};
$('#telegram').onclick = telegram;
$('#export').onclick = () => download('brief-' + data.day + '.txt', data.text);
$('#rules').onclick = rules;
$('#explain').onclick = explain;
$('#upload').onclick = upload;
$('#reset').onclick = () => {
  data = initial;
  render();
};
render();
