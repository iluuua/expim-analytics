-- Aggregate each one-to-many relation first. Two lots and three fees
-- for a sale must not turn into six copies of its revenue.
WITH costs AS (
    SELECT a.sale_id, SUM(a.qty * r.price) AS cost
    FROM allocation a JOIN receipt r ON r.id = a.lot_id
    GROUP BY a.sale_id
), charges AS (
    SELECT sale_id, SUM(amount) AS spending,
           SUM(CASE WHEN kind = 'fee' THEN amount ELSE 0 END) AS fee,
           SUM(CASE WHEN kind = 'shipping' THEN amount ELSE 0 END) AS shipping,
           SUM(CASE WHEN kind = 'ads' THEN amount ELSE 0 END) AS ads
    FROM expense GROUP BY sale_id
)
SELECT s.*, l.product, s.qty*s.price AS revenue, c.cost, e.spending,
       e.fee, e.shipping, e.ads, s.qty*s.price - c.cost - e.spending AS profit
FROM sale s JOIN listing l USING(market,sku)
JOIN costs c ON c.sale_id = s.id
JOIN charges e ON e.sale_id = s.id
WHERE s.day BETWEEN :start AND :end
ORDER BY s.day DESC, s.id DESC;
