// A daily series for short periods. Longer windows use equal, contiguous bins.
function trend(sales, start, end) {
  if (!sales.length) return '<div class="blank">Нет продаж</div>';
  const day = 86400000;
  const first = Date.parse(start);
  const count = (Date.parse(end) - first) / day + 1;
  const step = Math.ceil(count / 8);
  const bins = Array.from({ length: Math.ceil(count / step) }, () => 0);
  for (const sale of sales) {
    bins[Math.floor((Date.parse(sale.day) - first) / day / step)] +=
      sale.profit;
  }
  const max = Math.max(0, ...bins),
    min = Math.min(0, ...bins);
  const scale = 100 / (max - min || 1);
  const zero = max === min ? 50 : max * scale;
  const dayAt = (i) =>
    date(new Date(first + i * day).toISOString().slice(0, 10));
  const short = (n) =>
    Math.abs(n) < 100000
      ? rub(n).replace(" ₽", "")
      : (n / 100).toLocaleString("ru-RU", {
          notation: "compact",
          maximumFractionDigits: 1,
        });
  return `<div class="trend"><div class="chart-label">${step === 1 ? "По дням, ₽" : "По периодам, ₽"}</div>
    <div class="plot" style="--zero:${zero}%">${bins
      .map((n, i) => {
        const left = dayAt(i * step),
          right = dayAt(Math.min(count, (i + 1) * step) - 1);
        const full =
          (left === right ? left : left + " – " + right) + " · " + rub(n);
        const label =
          count > 366 ? left.slice(3, 6) + left.slice(-2) : left.slice(0, 5);
        const top = zero - Math.max(n, 0) * scale;
        return `<div class="bin" tabindex="0" aria-label="${full}">
        <div class="stick ${n < 0 ? "down" : ""}" style="top:${top}%;height:${Math.abs(n) * scale}%"></div>
        <span class="value" style="bottom:calc(${100 - top}% + 4px)">${n ? short(n) : ""}</span>
        <small>${label}</small><div class="tip">${full}</div></div>`;
      })
      .join("")}</div></div>`;
}

function expenseChart(sales) {
  const total = sum(sales, "spending");
  const title = "<h2>Расходы</h2>";
  if (!total) return title + empty("Нет расходов");
  const fees = [
    ["Комиссия", "fee", "#117863"],
    ["Логистика", "shipping", "#eca952"],
    ["Реклама", "ads", "#6f83ca"],
  ]
    .map(([label, key, color]) => [label, sum(sales, key), color])
    .sort((a, b) => b[1] - a[1]);
  let offset = 0;
  const arcs = fees.map(([, n, color]) => {
    const size = (100 * n) / total;
    const arc = `<circle r="42" cx="50" cy="50" pathLength="100" stroke="${color}"
      stroke-dasharray="${size} ${100 - size}" stroke-dashoffset="${-offset}" />`;
    offset += size;
    return arc;
  });
  return (
    title +
    `<div class="breakdown"><svg viewBox="0 0 100 100" aria-hidden="true">${arcs.join("")}</svg>
    <div class="legend">${fees
      .map(
        ([label, n, color]) => `<div>
      <span><i class="dot" style="background:${color}"></i>${label}</span>
      <small>${pct(n, total)}</small><b>${rub(n)}</b></div>`,
      )
      .join("")}</div></div>`
  );
}
