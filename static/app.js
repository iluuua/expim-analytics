"use strict";
const $ = (id) => document.getElementById(id);
const rub = (n) =>
  (n / 100)
    .toLocaleString("ru-RU", { maximumFractionDigits: 2 })
    .replaceAll("\u00a0", " ") + " ₽";
const pct = (n, d) =>
  d
    ? ((100 * n) / d).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) +
      "%"
    : "нет продаж";
const date = (day) => day.split("-").reverse().join(".");
const sum = (rows, key) => rows.reduce((a, r) => a + r[key], 0);
const amount = (n) => `<b class="${n < 0 ? "loss" : "gain"}">${rub(n)}</b>`;
const product = (row) => data.products[row.product];
const remaining = (r) => r.price * r.remaining;
const empty = (label) => `<p class="empty">${label}</p>`;
let filter = null;
let data,
  grouping = "product",
  journal = "sales";

function table(headers, rows) {
  return `<div class="scroll"><table><thead><tr>${headers.map((x) => `<th>${x}</th>`).join("")}</tr></thead>
  <tbody>${rows.map((row) => `<tr>${row.map((x, i) => `<td data-label="${headers[i]}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

let metric = "profit",
  previous = null;
function overview() {
  const { sales, start, end } = data;
  $("inventory").textContent =
    "На складе · " + rub(data.stock.reduce((acc, r) => acc + remaining(r), 0));
  $("range").textContent = date(start) + " – " + date(end);
  $("overview").innerHTML = Object.entries(metrics)
    .map(
      ([key, title]) =>
        '<button data-metric="' +
        key +
        '" aria-pressed="' +
        (key === metric) +
        '"><span>' +
        title +
        "</span><strong>" +
        rub(sum(sales, key)) +
        "</strong>" +
        series(periodBins(data, key), [], true) +
        "</button>",
    )
    .join("");
  const total = sum(sales, metric);
  const prevBins = previous ? periodBins(previous, metric) : [];
  $("chart").innerHTML =
    "<h2>" +
    metrics[metric] +
    ' за период</h2><div class="total">' +
    rub(total) +
    "</div>" +
    (sales.length || previous?.sales.length
      ? series(periodBins(data, metric), prevBins)
      : '<p class="empty">Нет продаж</p>') +
    (previous
      ? '<div class="legend"><span>Выбранный период</span><span>Предыдущий · ' +
        rub(sum(previous.sales, metric)) +
        "</span></div>"
      : "");
  const costs = [
    ["Выручка", "revenue"],
    ["Себестоимость", "cost"],
    ["Комиссия", "fee"],
    ["Реклама", "ads"],
    ["Логистика", "shipping"],
    ["Прибыль", "profit"],
  ];
  $("expenses").innerHTML =
    "<h2>Расчёт прибыли</h2>" +
    costs
      .map(
        ([name, key]) =>
          '<div class="line"><span>' +
          name +
          "</span>" +
          (key === "profit"
            ? amount(sum(sales, key))
            : "<b>" + rub(sum(sales, key)) + "</b>") +
          "</div>",
      )
      .join("") +
    '<div class="line"><span>Маржа</span><b>' +
    pct(sum(sales, "profit"), sum(sales, "revenue")) +
    "</b></div>";
}
$("overview").onclick = (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  metric = button.dataset.metric;
  overview();
  $("overview")
    .querySelector("[aria-pressed=true]")
    .focus({ preventScroll: true });
};
$("compare").onclick = async () => {
  if (!data) return;
  if (previous) {
    previous = null;
  } else {
    const current = data;
    const end = Date.parse(data.start) - DAY,
      start = end - (Date.parse(data.end) - Date.parse(data.start));
    const iso = (t) => new Date(t).toISOString().slice(0, 10);
    try {
      const result = await request(
        "/report?start=" + iso(start) + "&end=" + iso(end),
      );
      if (current !== data) return;
      previous = result;
    } catch (error) {
      $("notice").textContent = error.message;
      return;
    }
  }
  $("compare").setAttribute("aria-pressed", !!previous);
  overview();
};
document.addEventListener("click", (e) => {
  if (!e.target.closest("#dates")) $("dates").open = false;
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") $("dates").open = false;
});
function analysis() {
  const groups = new Map();
  for (const sale of data.sales) {
    const key = grouping === "market" ? sale.market : product(sale);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(sale);
  }
  const rows = [...groups]
    .sort((a, b) => sum(b[1], "profit") - sum(a[1], "profit"))
    .map(([name, sales]) => {
      const profit = sum(sales, "profit"),
        revenue = sum(sales, "revenue");
      return [
        `<button class="drill" data-group="${name}" aria-label="Продажи · ${name}">${name} ↘</button>`,
        sum(sales, "qty"),
        rub(revenue),
        rub(sum(sales, "cost")),
        rub(sum(sales, "spending")),
        amount(profit),
        pct(profit, revenue),
      ];
    });
  $("analysis").innerHTML = rows.length
    ? table(
        [
          grouping === "market" ? "Площадка" : "Товар",
          "Шт.",
          "Выручка",
          "Себестоимость",
          "Расходы",
          "Прибыль",
          "Маржа",
        ],
        rows,
      )
    : empty("Нет продаж");
}

const compactDay = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
function reportDay(day) {
  const crossesYears = data.start.slice(0, 4) !== data.end.slice(0, 4);
  return crossesYears ? date(day) : compactDay.format(new Date(day));
}

function stock() {
  const lots = data.stock;
  const total = lots.reduce((acc, r) => acc + remaining(r), 0);
  const rows = Object.entries(data.products).map(([id, name]) => {
    const parts = lots.filter((r) => r.product === id);
    const list = parts
      .map((r) => `${date(r.day)} · ${r.remaining} × ${rub(r.price)}`)
      .join("<br>");
    const lotsLabel =
      parts.length > 0
        ? `<details><summary>${parts.length === 1 ? `${parts[0].remaining} × ${rub(parts[0].price)}` : `Партии (${parts.length})`}</summary><div class="lot-details">${list}</div></details>`
        : "Нет в наличии";
    return [
      `<b>${name}</b>`,
      lotsLabel,
      sum(parts, "remaining"),
      rub(parts.reduce((acc, r) => acc + remaining(r), 0)),
    ];
  });
  $("store").innerHTML =
    `<div class="line"><h2>Остатки</h2><span class="muted">на <time datetime="${data.end}" title="${date(data.end)}">${reportDay(data.end)}</time></span>
    <b>${sum(lots, "remaining")} шт. · ${rub(total)}</b></div>` +
    table(
      ["Товар", "Партии по закупочной цене", "Остаток, шт.", "Стоимость"],
      rows,
    );
}

function operations() {
  const rows = filter
    ? data.sales.filter((s) => s.market === filter || product(s) === filter)
    : data[journal];
  $("clear").hidden = !filter;
  $("clear").textContent = filter ? filter + " ×" : "";
  if (!rows.length) {
    $("operations").innerHTML = empty("Нет операций");
  } else if (journal === "receipts") {
    $("operations").innerHTML = table(
      ["Дата", "Партия", "Товар", "Шт.", "Цена", "Закупка"],
      rows.map((r) => [
        `<time datetime="${r.day}" title="${date(r.day)}">${reportDay(r.day)}</time>`,
        "№" + r.id,
        product(r),
        r.qty,
        rub(r.price),
        rub(r.qty * r.price),
      ]),
    );
  } else {
    $("operations").innerHTML = rows
      .map(
        (r) => `<details>
      <summary><b>${r.market}</b> · ${product(r)} · ${r.qty} шт.
      <span>Выручка ${rub(r.revenue)} · Прибыль ${amount(r.profit)}</span></summary>
      <p>Продажа №${r.id} · <time datetime="${r.day}">${date(r.day)}</time> · ${r.sku} · ${r.qty} × ${rub(r.price)} = ${rub(r.revenue)}</p>
      <p>FIFO · ${r.parts.map((p) => `партия №${p.lot_id} от ${date(p.day)} (${p.qty} × ${rub(p.price)})`).join(" + ")} = ${rub(r.cost)}</p>
      <p>Комиссия ${rub(r.fee)} + логистика ${rub(r.shipping)} + реклама ${rub(r.ads)} = ${rub(r.spending)}</p>
      <p>Прибыль · ${rub(r.revenue)} − ${rub(r.cost)} − ${rub(r.spending)} = ${amount(r.profit)} · Маржа ${pct(r.profit, r.revenue)}</p>
    </details>`,
      )
      .join("");
  }
}

function render(result) {
  data = result;
  previous = null;
  $("compare").setAttribute("aria-pressed", "false");
  $("dates").open = false;
  filter = null;
  $("period").elements.start.value = data.start;
  $("period").elements.end.value = data.end;
  overview();
  analysis();
  stock();
  operations();
  $("results").hidden = false;
  $("inventory").hidden = false;
  const wide = [
    Math.abs(sum(data.sales, "profit")),
    sum(data.sales, "revenue"),
    sum(data.sales, "spending"),
    sum(data.sales, "cost"),
    data.stock.reduce((acc, r) => acc + remaining(r), 0),
  ].some((n) => n >= 100000000);
  $("results").classList.toggle("large", wide);
}

$("analysis").onclick = (e) => {
  if (!e.target.dataset.group) return;
  filter = e.target.dataset.group;
  select("tabs", "sales");
  $("clear").focus({ preventScroll: true });
  $("journal").scrollIntoView();
};
$("clear").onclick = () => {
  filter = null;
  operations();
  $("tabs").firstElementChild.focus();
};

function select(id, key) {
  for (const button of $(id).children)
    button.setAttribute("aria-pressed", button.dataset.key === key);
  if (id === "groups") {
    grouping = key;
    analysis();
  } else {
    journal = key;
    operations();
  }
}
for (const id of ["groups", "tabs"])
  $(id).onclick = (e) => {
    if (!e.target.dataset.key) return;
    if (id === "tabs") filter = null;
    select(id, e.target.dataset.key);
  };

async function request(path, options) {
  const response = await fetch(path, options);
  const value = await response.json();
  if (!response.ok)
    throw new Error(value.error || "Не удалось получить данные.");
  return value;
}

let version = 0;
async function load(params = "") {
  const current = ++version;
  $("notice").textContent = "";
  try {
    const result = await request("/report?" + params);
    if (version === current) render(result);
  } catch (error) {
    if (version !== current) return;
    $("results").hidden = true;
    $("inventory").hidden = true;
    $("notice").textContent = error.message;
  }
}
$("period").onsubmit = (e) => {
  e.preventDefault();
  load(new URLSearchParams(new FormData(e.target)));
};
$("reset").onclick = () => load();

const entry = $("entry");
let clearNotice;
function fields() {
  const receipt = entry.elements.kind.value === "receipt";
  $("fees").hidden = $("fees").disabled = $("platform").hidden = receipt;
}
entry.elements.kind.onchange = fields;
$("open").onclick = () => {
  entry.reset();
  fields();
  entry.elements.day.value = data?.end || "2026-12-07";
  $("error").textContent = "";
  $("editor").showModal();
};
$("close").onclick = () => $("editor").close();
entry.onsubmit = async (e) => {
  e.preventDefault();
  const values = Object.fromEntries(new FormData(entry));
  $("save").disabled = true;
  try {
    const result = await request("/operations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    version++;
    render(result);
    select("tabs", values.kind === "sale" ? "sales" : "receipts");
    $("editor").close();
    $("notice").textContent = "Сохранено · весь период";
    clearTimeout(clearNotice);
    clearNotice = setTimeout(() => {
      if (!$("results").hidden) $("notice").textContent = "";
    }, 2600);
  } catch (error) {
    $("error").textContent = error.message;
  } finally {
    $("save").disabled = false;
  }
};
load();
