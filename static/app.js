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

let metric = "profit";
function overview() {
  const { sales, start, end } = data;
  $("inventory-label").textContent =
    "На складе · " + rub(data.stock.reduce((acc, r) => acc + remaining(r), 0));
  $("range-label").textContent =
    start === end ? date(start) : date(start) + " – " + date(end);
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
        series(periodBins(data, key), true) +
        "</button>",
    )
    .join("");
  const total = sum(sales, metric);
  $("chart").innerHTML =
    "<h2>" +
    metrics[metric] +
    ' за период</h2><div class="total">' +
    rub(total) +
    "</div>" +
    (sales.length
      ? series(periodBins(data, metric))
      : '<p class="empty">Нет продаж</p>');
  renderBreakdown(sales);
}

function groupSales(sales, groupBy) {
  const groups = new Map();
  for (const sale of sales) {
    const key = groupBy(sale);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(sale);
  }
  return groups;
}

function renderBreakdown(sales) {
  const groupRows = (key, groupBy) =>
    Array.from(groupSales(sales, groupBy), ([label, group]) => [
      label,
      sum(group, key),
    ]).sort((a, b) => b[1] - a[1]);
  const expenseRows = [
    ["Комиссия", sum(sales, "fee")],
    ["Реклама", sum(sales, "ads")],
    ["Логистика", sum(sales, "shipping")],
  ];
  const views = {
    profit: [
      "Расчёт прибыли",
      [
        ["Выручка", sum(sales, "revenue")],
        ["Себестоимость", sum(sales, "cost")],
        ...expenseRows,
      ],
    ],
    revenue: [
      "Выручка по площадкам",
      groupRows("revenue", (sale) =>
        sale.market === "WB" ? "Wildberries" : sale.market,
      ),
    ],
    cost: ["Себестоимость по товарам", groupRows("cost", product)],
    spending: ["Расходы по статьям", expenseRows.sort((a, b) => b[1] - a[1])],
  };
  const [title, rows] = views[metric];
  const row = (label, value, total = false) =>
    `<div class="line${total ? " breakdown-total" : ""}"><span>${label}</span>${value}</div>`;
  const total = sum(sales, metric);
  $("expenses").innerHTML =
    `<h2>${title}</h2>` +
    (rows.length
      ? rows
          .map(([label, value]) => row(label, `<b>${rub(value)}</b>`))
          .join("")
      : empty("Нет продаж за период")) +
    row(
      metric === "profit" ? "Прибыль" : "Итого",
      metric === "profit" ? amount(total) : `<b>${rub(total)}</b>`,
      true,
    ) +
    (metric === "profit"
      ? row("Маржа", `<b>${pct(total, sum(sales, "revenue"))}</b>`)
      : "");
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
document.addEventListener("click", (e) => {
  if (!e.target.closest("#dates")) $("dates").open = false;
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") $("dates").open = false;
});
function marketLogo(market) {
  const logo = market === "Ozon" ? "/ozon.svg" : "/wildberries.png";
  const label = market === "Ozon" ? "Ozon" : "Wildberries";
  return `<img class="market-logo" src="${logo}" alt="${label}">`;
}

function analysis() {
  const groups = groupSales(
    data.sales,
    grouping === "market" ? (sale) => sale.market : product,
  );
  const rows = [...groups]
    .sort((a, b) => sum(b[1], "profit") - sum(a[1], "profit"))
    .map(([name, sales]) => {
      const profit = sum(sales, "profit"),
        revenue = sum(sales, "revenue");
      return [
        `<button class="drill" data-group="${name}" aria-label="Продажи · ${name}">${grouping === "market" ? marketLogo(name) : name} <span aria-hidden="true">↘</span></button>`,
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
    const lotsLabel = parts
      .map((r) => `${r.remaining} × ${rub(r.price)}`)
      .join("<br>");
    return [
      `<b>${name}</b>`,
      lotsLabel || "Нет в наличии",
      sum(parts, "remaining"),
      rub(parts.reduce((acc, r) => acc + remaining(r), 0)),
    ];
  });
  $("store").innerHTML =
    `<div class="line"><h2>Остатки</h2>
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
    $("operations").innerHTML = table(
      ["Продажа", "Выручка", "Себестоимость FIFO", "Расходы", "Прибыль"],
      rows.map((r) => {
        const lots = r.parts
          .map((part) => `№${part.lot_id} · ${part.qty} × ${rub(part.price)}`)
          .join("<br>");
        return [
          `<div class="sale-label">${marketLogo(r.market)} <b>${product(r)}</b></div>
          <div class="row-detail" title="${date(r.day)}">№${r.id} · ${r.sku} · ${r.qty} шт.</div>`,
          `<b>${rub(r.revenue)}</b><div class="row-detail">${r.qty} × ${rub(r.price)}</div>`,
          `<b>${rub(r.cost)}</b><div class="row-detail">${lots}</div>`,
          `<b>${rub(r.spending)}</b><div class="row-detail">Комиссия ${rub(r.fee)}<br>Логистика ${rub(r.shipping)}<br>Реклама ${rub(r.ads)}</div>`,
          `${amount(r.profit)}<div class="row-detail">Маржа ${pct(r.profit, r.revenue)}</div>`,
        ];
      }),
    );
  }
}

function render(result) {
  data = result;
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
