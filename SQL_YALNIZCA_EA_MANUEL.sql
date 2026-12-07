-- Mevcut Cloudflare D1: newkankasitle-tribun / TRIBUN_DB
-- Bu kodu Console > Execute ile bir kez calistir.
CREATE TABLE IF NOT EXISTS ea_manual_snapshot (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  data_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
