CREATE TABLE IF NOT EXISTS product (
    id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS listing (
    market TEXT NOT NULL, sku TEXT NOT NULL, product TEXT NOT NULL REFERENCES product,
    PRIMARY KEY (market, sku), UNIQUE(market, product)
);
CREATE TABLE IF NOT EXISTS receipt (
    id INTEGER PRIMARY KEY, day TEXT NOT NULL, product TEXT NOT NULL REFERENCES product,
    qty INTEGER NOT NULL CHECK(qty>0), price INTEGER NOT NULL CHECK(price>0)
);
CREATE TABLE IF NOT EXISTS sale (
    id INTEGER PRIMARY KEY, day TEXT NOT NULL, market TEXT NOT NULL, sku TEXT NOT NULL,
    qty INTEGER NOT NULL CHECK(qty>0), price INTEGER NOT NULL CHECK(price>0),
    FOREIGN KEY (market, sku) REFERENCES listing
);
CREATE TABLE IF NOT EXISTS expense (
    sale_id INTEGER NOT NULL REFERENCES sale, kind TEXT NOT NULL CHECK(kind IN ('fee','shipping','ads')),
    amount INTEGER NOT NULL CHECK(amount>=0), PRIMARY KEY(sale_id,kind)
);
CREATE TABLE IF NOT EXISTS allocation (
    sale_id INTEGER NOT NULL REFERENCES sale, lot_id INTEGER NOT NULL REFERENCES receipt,
    qty INTEGER NOT NULL CHECK(qty>0), PRIMARY KEY(sale_id,lot_id)
);
