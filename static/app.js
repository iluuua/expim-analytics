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

function overview() {
  const { sales, stock, start, end } = data;
  const revenue = sum(sales, "revenue"),
    profit = sum(sales, "profit");
  const metrics = [
    ["Выручка", revenue, "M3 17l6-6 4 4 8-9M14 6h7v7"],
    [
      "Себестоимость",
      sum(sales, "cost"),
      "M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10",
    ],
    ["Расходы", sum(sales, "spending"), "M4 5l15 15M19 9v11H8"],
    [
      "На складе",
      stock.reduce((acc, r) => acc + remaining(r), 0),
      "M3 21V8l9-5 9 5v13z M7 21V11h10v10M7 16h10",
    ],
  ];
  $("overview").innerHTML =
    `<div class="hero ${profit < 0 ? "negative" : ""}"><div class="balance">
    ${profit < 0 ? "Убыток" : "Прибыль"}<strong>${rub(Math.abs(profit))}</strong>
    ${revenue ? `<small>Маржа ${pct(profit, revenue)}</small>` : ""}</div>
    ${trend(sales, start, end)}</div>
    <div class="metrics">${metrics
      .map(
        ([label, n, icon]) =>
          `<div class="metric"><span><svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
        <path d="${icon}"/></svg>${label}</span><b>${rub(n)}</b></div>`,
      )
      .join("")}</div>`;
  $("expenses").innerHTML = expenseChart(sales);
}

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

function stock() {
  const lots = data.stock;
  const total = lots.reduce((acc, r) => acc + remaining(r), 0);
  const rows = Object.entries(data.products).map(([id, name]) => {
    const parts = lots.filter((r) => r.product === id);
    const list = parts
      .map((r) => `${date(r.day)} · ${r.remaining} × ${rub(r.price)}`)
      .join("<br>");
    const lotsLabel =
      parts.length > 2
        ? `<details><summary>Партии (${parts.length})</summary>${list}</details>`
        : list;
    return [
      `<b>${name}</b>`,
      lotsLabel || "Нет в наличии",
      sum(parts, "remaining"),
      rub(parts.reduce((acc, r) => acc + remaining(r), 0)),
    ];
  });
  $("store").innerHTML =
    `<div class="line"><h2>Остатки</h2><span class="muted">на ${date(data.end)}</span>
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
        date(r.day),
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
      <summary>${date(r.day)} · <b>${r.market}</b> · ${product(r)} · ${r.qty} шт.
      <span>Выручка ${rub(r.revenue)} · Прибыль ${amount(r.profit)}</span></summary>
      <p>Продажа №${r.id} · ${r.sku} · ${r.qty} × ${rub(r.price)} = ${rub(r.revenue)}</p>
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
  filter = null;
  $("period").elements.start.value = data.start;
  $("period").elements.end.value = data.end;
  overview();
  analysis();
  stock();
  operations();
  $("results").hidden = false;
  const wide = [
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
