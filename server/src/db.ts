import postgres from 'postgres'

// Single PostgreSQL client for the whole server. Import this `sql` everywhere
// a query is needed — `postgres` manages an internal connection pool, so we
// create exactly one instance and reuse it.
//
// GOLDEN RULE: connection details are read from env vars (see server/.env),
// never hardcoded — so moving from the local mini-PC to a cloud DB later is a
// config change, not a code change.
const sql = postgres({
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME ?? 'hotel_oms',
  username: process.env.DB_USER ?? 'postgres',
  password: process.env.DB_PASSWORD ?? '',
})

export default sql
