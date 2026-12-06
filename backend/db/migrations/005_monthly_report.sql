-- 005: the library's monthly report (collection, subjects by Dewey class, usage), one value
-- per series per month. Served by GET /api/reports/monthly in the same shape as the old JSON.

CREATE TABLE IF NOT EXISTS monthly_report_meta (
  id integer PRIMARY KEY CHECK (id = 1),
  source text
);

CREATE TABLE IF NOT EXISTS monthly_report_series (
  group_name text NOT NULL CHECK (group_name IN ('collection', 'subjects', 'usage')),
  series_key text NOT NULL,
  label text NOT NULL,
  class_no text,
  sort_order integer NOT NULL,
  PRIMARY KEY (group_name, series_key)
);

CREATE TABLE IF NOT EXISTS monthly_report_values (
  group_name text NOT NULL,
  series_key text NOT NULL,
  month char(7) NOT NULL CHECK (month ~ '^\d{4}-\d{2}$'),
  value numeric,
  PRIMARY KEY (group_name, series_key, month),
  FOREIGN KEY (group_name, series_key) REFERENCES monthly_report_series ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_monthly_report_values_month ON monthly_report_values (month);
