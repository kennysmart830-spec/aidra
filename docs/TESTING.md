# Testing

## Every change

```bash
pnpm typecheck && pnpm test && pnpm --filter @aidra/web build
```

GitHub runs the same checks on every push (Actions tab).

## End-to-end API test (local database)

Runs the real web app against a local PostgreSQL and acts as two devices of one
test user: devices, settings, sync (including 20 simultaneous changes and the
live stream), talking to Aidra (demo mode), export, remote sign-out and account
deletion. It never touches the live Neon database.

```bash
# 1. Start a throwaway PostgreSQL on port 5433 and create the tables
PG=/usr/lib/postgresql/16/bin; D=/var/lib/postgresql/aidra-test
su postgres -c "$PG/initdb -D $D -A trust -U postgres && $PG/pg_ctl -D $D -l $D.log -o '-p 5433 -k /tmp' start"
psql -h 127.0.0.1 -p 5433 -U postgres -c "create database aidra_test"
for f in packages/db/migrations/*.sql; do sed 's/--> statement-breakpoint//g' $f | psql -q -h 127.0.0.1 -p 5433 -U postgres -d aidra_test -v ON_ERROR_STOP=1; done

# 2. A test user with two sessions (two devices)
psql -h 127.0.0.1 -p 5433 -U postgres -d aidra_test -c "
  insert into users (id, email, name) values ('11111111-1111-4111-8111-111111111111','robot@example.com','Test Robot');
  insert into sessions (user_id, token, expires_at) values
    ('11111111-1111-4111-8111-111111111111','local-test-token', now() + interval '1 hour'),
    ('11111111-1111-4111-8111-111111111111','local-test-token-2', now() + interval '1 hour');"

# 3. Run the app against it, then the test
cd apps/web && pnpm build
DATABASE_URL=postgresql://postgres@127.0.0.1:5433/aidra_test BETTER_AUTH_SECRET=local-only-secret-1234567890 \
  BETTER_AUTH_URL=http://localhost:3124 PORT=3124 pnpm start &
node scripts/api-e2e.mjs
```

The last line prints `ALL PASSED` or the number of failures.
