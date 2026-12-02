CREATE TABLE IF NOT EXISTS payment_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  checkout_session_id TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  utm_term TEXT,
  utm_content TEXT,
  offer_code TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
