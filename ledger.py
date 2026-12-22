"""One local ledger. All monetary values are integer kopecks."""

from collections import defaultdict, deque
from datetime import date
from pathlib import Path
import re
import sqlite3

ROOT = Path(__file__).resolve().parent
REPORT = (ROOT / "report.sql").read_text(encoding="utf-8")
FEES = ("fee", "shipping", "ads")


def connect(path=":memory:"):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    db.executescript((ROOT / "schema.sql").read_text(encoding="utf-8"))
    with db:
        if not db.execute("SELECT 1 FROM product").fetchone():
            db.executemany(
                "INSERT INTO product VALUES (?,?)", [("A", "Товар А"), ("B", "Товар Б")]
            )
            db.executemany(
                "INSERT INTO listing VALUES (?,?,?)",
                [
                    ("Ozon", "OZ-01", "A"),
                    ("Ozon", "OZ-02", "B"),
                    ("WB", "WB-91", "A"),
                    ("WB", "WB-92", "B"),
                ],
            )
            db.executemany(
                "INSERT INTO receipt VALUES (NULL,?,?,?,?)",
                [
                    ("2026-12-01", "A", 1, 80000),
                    ("2026-12-03", "A", 3, 100000),
                    ("2026-12-04", "B", 5, 60000),
                ],
            )
            sale(db, "2026-12-05", "Ozon", "A", 2, 150000, (30000, 10000, 15000))
            sale(db, "2026-12-06", "WB", "A", 1, 150000, (15000, 5000, 10000))
            sale(db, "2026-12-07", "Ozon", "B", 2, 120000, (24000, 12000, 8000))
            rebuild(db)
    return db


def sale(db, day, market, product, qty, price, fees):
    listing = db.execute(
        "SELECT sku FROM listing WHERE market=? AND product=?", (market, product)
    ).fetchone()
    if not listing:
        raise ValueError("Укажите площадку и товар.")
    sid = db.execute(
        "INSERT INTO sale VALUES (NULL,?,?,?,?,?)",
        (day, market, listing[0], qty, price),
    ).lastrowid
    db.executemany(
        "INSERT INTO expense VALUES (?,?,?)",
        [(sid, key, amount) for key, amount in zip(FEES, fees, strict=True)],
    )


def rebuild(db):
    """Replay the whole history, including sales after a backdated insert."""
    db.execute("DELETE FROM allocation")
    lots = defaultdict(deque)
    for lot in db.execute("SELECT * FROM receipt ORDER BY day,id"):
        lots[lot["product"]].append([lot["day"], lot["id"], lot["qty"]])
    for row in db.execute("""SELECT s.*, l.product FROM sale s
                             JOIN listing l USING(market,sku) ORDER BY day,id"""):
        queue = lots[row["product"]]
        need = row["qty"]
        while need:
            if not queue or queue[0][0] > row["day"]:
                day = date.fromisoformat(row["day"]).strftime("%d.%m.%Y")
                raise ValueError(
                    f"На {day} не хватает {need} шт. Проверьте дату и количество."
                )
            lot = queue[0]
            take = min(need, lot[2])
            db.execute(
                "INSERT INTO allocation VALUES (?,?,?)", (row["id"], lot[1], take)
            )
            need -= take
            lot[2] -= take
            if not lot[2]:
                queue.popleft()


def valid_day(value):
    try:
        if date.fromisoformat(value).isoformat() == value:
            return value
    except (ValueError, TypeError):
        pass
    raise ValueError("Укажите дату в формате ГГГГ-ММ-ДД.")


def money(value):
    if not re.fullmatch(r"[0-9]{1,7}([.,][0-9]{1,2})?", str(value)):
        raise ValueError("Укажите сумму от 0 до 9 999 999,99 ₽ с точностью до копейки.")
    rubles, _, cents = str(value).replace(",", ".").partition(".")
    return int(rubles) * 100 + int(cents.ljust(2, "0"))


def add(db, data):
    if not isinstance(data, dict) or data.get("product") not in ("A", "B"):
        raise ValueError("Выберите товар.")
    day = valid_day(data.get("day"))
    product = data["product"]
    price = money(data.get("price"))
    if not price or not re.fullmatch("[1-9][0-9]{0,3}", str(data.get("qty"))):
        raise ValueError("Укажите положительную цену и количество от 1 до 9 999 шт.")
    qty = int(data["qty"])
    with db:
        if data.get("kind") == "receipt":
            db.execute(
                "INSERT INTO receipt VALUES (NULL,?,?,?,?)", (day, product, qty, price)
            )
        elif data.get("kind") == "sale" and data.get("market") in ("Ozon", "WB"):
            sale(
                db,
                day,
                data["market"],
                product,
                qty,
                price,
                [money(data.get(k, "0")) for k in FEES],
            )
        else:
            raise ValueError("Проверьте тип операции и площадку.")
        rebuild(db)


def report(db, start="", end=""):
    first, last = db.execute("""SELECT min(day),max(day) FROM
        (SELECT day FROM receipt UNION ALL SELECT day FROM sale)""").fetchone()
    start, end = valid_day(start or first), valid_day(end or last)
    if start > end:
        raise ValueError("Начало периода позже его окончания.")
    sales = [dict(r) for r in db.execute(REPORT, {"start": start, "end": end})]
    lots = [
        dict(r)
        for r in db.execute(
            """
        SELECT r.*, r.qty - COALESCE(used.qty,0) AS remaining
        FROM receipt r LEFT JOIN (
            SELECT a.lot_id, SUM(a.qty) AS qty FROM allocation a
            JOIN sale s ON s.id=a.sale_id WHERE s.day<=? GROUP BY a.lot_id
        ) used ON used.lot_id=r.id WHERE r.day<=? ORDER BY r.day,r.id""",
            (end, end),
        )
    ]
    parts = defaultdict(list)
    for r in db.execute(
        """SELECT a.*, r.day, r.price FROM allocation a
            JOIN receipt r ON r.id=a.lot_id JOIN sale s ON s.id=a.sale_id
            WHERE s.day BETWEEN ? AND ? ORDER BY r.day,r.id""",
        (start, end),
    ):
        parts[r["sale_id"]].append(dict(r))
    for row in sales:
        row["parts"] = parts[row["id"]]
    return dict(
        start=start,
        end=end,
        sales=sales,
        products=dict(db.execute("SELECT * FROM product")),
        receipts=[r for r in reversed(lots) if r["day"] >= start],
        stock=[r for r in lots if r["remaining"]],
    )
