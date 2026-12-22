const DAY = 86400000;
const metrics = {
  profit: "Прибыль",
  revenue: "Выручка",
  cost: "Себестоимость",
  spending: "Расходы",
};

function periodBins(report, key) {
  const first = Date.parse(report.start);
  const days = (Date.parse(report.end) - first) / DAY + 1;
  const step = Math.ceil(days / 12);
  const labels = (i) =>
    date(new Date(first + i * DAY).toISOString().slice(0, 10));
  const bins = Array.from({ length: Math.ceil(days / step) }, (_, i) => {
    const start = labels(i * step),
      end = labels(Math.min(days, (i + 1) * step) - 1);
    return {
      value: 0,
      label: days > 366 ? start.slice(3) : start.slice(0, 5),
      range: start === end ? start : start + " – " + end,
    };
  });
  for (const s of report.sales)
    bins[Math.floor((Date.parse(s.day) - first) / DAY / step)].value += s[key];
  return bins;
}

function series(bins, previous = [], small = false) {
  const values = [...bins, ...previous].map((b) => b.value);
  if (bins.length === 1 && !small) {
    const scale = Math.max(1, ...values.map(Math.abs));
    return (
      '<div class="single">' +
      [...bins, ...previous]
        .map(
          (b) =>
            '<div class="line"><span>' +
            b.range +
            "</span><b>" +
            rub(b.value) +
            '</b></div><div class="track"><div class="' +
            (b.value < 0 ? "minus" : "") +
            '" style="width:' +
            (100 * Math.abs(b.value)) / scale +
            '%"></div></div>',
        )
        .join("") +
      "</div>"
    );
  }
  const low = Math.min(0, ...values),
    high = Math.max(0, ...values);
  const unit = Math.pow(10, Math.floor(Math.log10(high - low || 1)));
  const bottom = Math.floor(low / unit) * unit,
    top = Math.ceil(high / unit) * unit || (low ? 0 : 1);
  const x = (i) => (bins.length === 1 ? 50 : (100 * i) / (bins.length - 1));
  const y = (v) => (100 * (top - v)) / (top - bottom);
  function path(rows, compare) {
    if (!rows.length) return "";
    const points = rows.map((b, i) => x(i) + "," + y(b.value)).join(" ");
    return (
      '<polyline vector-effect="non-scaling-stroke" class="' +
      (compare ? "previous" : "current") +
      '" points="' +
      points +
      '"/>'
    );
  }
  const svg =
    '<svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">' +
    path(previous, true) +
    path(bins, false) +
    "</svg>";
  if (small) return bins.length > 1 ? svg : "";
  const ticks = Array.from({ length: 5 }, (_, i) => {
    const value = (bottom + ((top - bottom) * i) / 4) / 100;
    const label = value.toLocaleString("ru-RU", {
      notation: Math.abs(value) >= 10000 ? "compact" : "standard",
      maximumFractionDigits: 2,
    });
    return (
      '<div class="tick" style="bottom:' +
      i * 25 +
      '%"><span>' +
      label +
      "</span></div>"
    );
  }).join("");
  const points = bins
    .map((b, i) => {
      const prior = previous[i];
      const hint =
        b.range +
        " · " +
        rub(b.value) +
        (prior ? "<br>" + prior.range + " · " + rub(prior.value) : "");
      return (
        '<div class="point" tabindex="0" role="img" aria-label="' +
        hint.replace("<br>", ", ") +
        '" style="left:' +
        x(i) +
        "%;--height:" +
        y(b.value) +
        "%;--width:" +
        100 / Math.max(1, bins.length - 1) +
        '%"><i></i><small>' +
        b.label +
        '</small><span class="tip">' +
        hint +
        "</span></div>"
      );
    })
    .join("");
  return '<div class="plot">' + ticks + svg + points + "</div>";
}
