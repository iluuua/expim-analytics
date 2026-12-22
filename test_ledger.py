import unittest
from ledger import add, connect, report


class LedgerTest(unittest.TestCase):
    def setUp(self):
        self.db = connect()
        self.addCleanup(self.db.close)

    def test_seed_and_two_lot_sale(self):
        data = report(self.db)
        sales = data["sales"]
        sums = [
            sum(s[k] for s in sales) for k in ("revenue", "cost", "spending", "profit")
        ]
        self.assertEqual(sums, [690000, 400000, 129000, 161000])
        self.assertEqual([s["profit"] for s in sales], [76000, 20000, 65000])
        self.assertEqual(
            [(p["qty"], p["price"]) for p in sales[-1]["parts"]],
            [(1, 80000), (1, 100000)],
        )
        self.assertEqual(
            sum(r["remaining"] * r["price"] for r in data["stock"]), 280000
        )

    def test_date_window_keeps_history_and_excludes_future(self):
        data = report(self.db, "2026-12-06", "2026-12-06")
        self.assertEqual([s["cost"] for s in data["sales"]], [100000])
        self.assertEqual(data["receipts"], [])
        self.assertEqual(
            [(r["product"], r["remaining"]) for r in data["stock"]],
            [("A", 1), ("B", 5)],
        )
        self.assertEqual(report(self.db, "2026-11-01", "2026-11-30")["stock"], [])
        with self.assertRaises(ValueError):
            report(self.db, "2026-12-02", "2026-12-01")

    def test_retroactive_changes_and_rollback(self):
        before = report(self.db)
        sale = dict(
            kind="sale", market="WB", product="A", day="2026-12-04", qty=2, price="1200"
        )
        with self.assertRaisesRegex(ValueError, "06.12.2026"):
            add(self.db, sale)  # feasible on the 4th, breaks the 6th
        self.assertEqual(report(self.db), before)
        with self.assertRaises(ValueError):
            add(self.db, dict(sale, day="2026-12-01"))  # no borrowing future stock
        add(
            self.db,
            dict(kind="receipt", product="A", day="2026-11-30", qty=1, price="700,01"),
        )
        self.assertEqual(report(self.db)["sales"][-1]["cost"], 150001)
        add(self.db, dict(sale, ads="0.02"))
        result = report(self.db)
        self.assertEqual(result["sales"][-1]["profit"], 89997)
        self.assertEqual(result["sales"][-2]["cost"], 200000)
        self.assertEqual([r["product"] for r in result["stock"]], ["B"])


if __name__ == "__main__":
    unittest.main()
