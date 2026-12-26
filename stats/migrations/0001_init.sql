-- Статистика ЕДНО РЕШЕНИЕ (Cloudflare D1 / SQLite).
-- Пазят се само обобщени броячи по дни. Няма IP адреси, идентификатори, бисквитки или сурови събития.
CREATE TABLE IF NOT EXISTS counts (
  day    TEXT NOT NULL,              -- дата по българско време, YYYY-MM-DD
  metric TEXT NOT NULL,              -- visit, pv, engaged, sstart, sdone, next, vstart, vdone, filtered
  dim    TEXT NOT NULL DEFAULT '',   -- '' = общо; path, source, device, landing, video, situation, flow, reason
  val    TEXT NOT NULL DEFAULT '',
  n      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, metric, dim, val)
) WITHOUT ROWID;                     -- без отделен индекс: всяко +1 е един записан ред (лимитите на D1)
-- Служебни стойности (броене на неуспешни входове в админ панела по 10-минутни интервали).
CREATE TABLE IF NOT EXISTS meta (
  k TEXT PRIMARY KEY,
  v TEXT,
  t INTEGER
);
