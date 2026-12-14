# Migrations

Plain SQL files, run in order, each safe to run more than once (`IF NOT EXISTS`). New databases don't need them: `schema.sql` already has every change.

| File | What it does |
|---|---|
| `001_emails_enabled.sql` | Adds `users.emails_enabled` for the profile page's "pause all emails" switch |
| `002_north_ogden_store.sql` | Adds the North Ogden Smith's (70600279) and a listing there for every product already tracked |
| `003_walmart.sql` | Adds Walmart.com as a retailer and online store |

## Database migrations

Run each new file against every existing database: local dev, local test, and RDS. These commands are for PowerShell from the repo root, and use the `psql` inside the `tagvello-db` Docker container, so you don't need Postgres installed on Windows.

**Local dev and test databases (Docker):**

```powershell
Get-Content backend\migrations\001_emails_enabled.sql | docker exec -i tagvello-db psql -U tagvello -d tagvello
Get-Content backend\migrations\001_emails_enabled.sql | docker exec -i tagvello-db psql -U tagvello -d tagvello_test
```

Each prints `ALTER TABLE`. (PowerShell has no `<` redirect, which is why the file is piped in with `Get-Content`.)

**RDS:**

1. Get the database host: `sam list stack-outputs --stack-name tagvello` (look for `DatabaseHost`), or the RDS console.
2. Run the file through the same container, pointing at RDS. Use the `DB_PASSWORD` from your `.env`:

```powershell
$host_ = "YOUR-DatabaseHost-VALUE"
$pw = "YOUR-DB-PASSWORD"
Get-Content backend\migrations\001_emails_enabled.sql | docker exec -i tagvello-db psql "postgresql://tagvello:$pw@${host_}:5432/tagvello?sslmode=require"
```

3. Check it worked:

```powershell
docker exec -i tagvello-db psql "postgresql://tagvello:$pw@${host_}:5432/tagvello?sslmode=require" -c "\d users"
```

You should see `emails_enabled | boolean | not null | true`.

Run the migration on RDS before or right after `sam deploy`. If the new code runs first, `/me` and the alert checker fail until the column exists.
