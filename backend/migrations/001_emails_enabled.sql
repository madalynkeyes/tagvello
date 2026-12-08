-- Profile page: let users pause every price-drop email.
-- Safe to run more than once. Run on local Docker, the test database, and RDS.
ALTER TABLE users ADD COLUMN IF NOT EXISTS emails_enabled BOOLEAN NOT NULL DEFAULT true;
