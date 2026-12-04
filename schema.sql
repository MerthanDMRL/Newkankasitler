-- Newkankasitle Tribun Akisi: Cloudflare D1 schema (run once in D1 Console).
CREATE TABLE IF NOT EXISTS tribune_posts (
    id TEXT PRIMARY KEY,
    author TEXT NOT NULL,
    body TEXT NOT NULL,
    parent_id TEXT,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tribune_date ON tribune_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tribune_parent ON tribune_posts(parent_id);

-- 15-gunluk saklama politikasi sunucu fonksiyonunda uygulanir;
-- var olan tabloya yeni sutun eklemek gerekmez.
-- Her GET/POST istegi suresi dolan satirlari ve yetim yorumlari temizler.
