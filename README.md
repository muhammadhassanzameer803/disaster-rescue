# Smart Disaster Help & Rescue Management System

Citizens ask for help, administrators send a rescue team, and everyone sees where things stand.
Built for the Advanced DBMS semester project with Node.js, Express and PostgreSQL.

Live: https://disaster-rescue-umber.vercel.app

## Run it

Needs Node.js 20 or newer.

```bash
npm install
npm start
```

The browser opens at `http://localhost:3001` (or the next free port). With no configuration the app runs in
**demo mode**: a real PostgreSQL engine ([PGlite](https://pglite.dev)) inside the app, filled with sample data.
Demo data is lost on restart.

| Demo account | Email | Password |
|---|---|---|
| Admin | admin@rescue.pk | admin123 |
| Citizen | sara@citizen.pk | user123 |
| Rescue Team | usman@rescue.pk | rescue123 |
| Volunteer | zara@volunteer.pk | vol123 |

### Keep the data: connect Neon or any PostgreSQL

1. Copy `.env.example` to `.env`.
2. Set `DATABASE_URL`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
3. Run `npm start`. Tables, views and triggers are created automatically.

### First administrator

Nobody can sign up as an administrator. The first one comes from `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
The demo passwords above are public, so they are blocked on a real database unless `SEED_DEMO=true`.

### Upgrading from version 1

Existing users, disasters and requests are kept. On the first start:

- plaintext passwords are replaced by hashes, and people keep signing in with the same password;
- accounts still using a demo password are blocked. For `admin@rescue.pk`, set `ADMIN_EMAIL=admin@rescue.pk` and a new `ADMIN_PASSWORD`;
- requests are linked to the citizen with the same name, if exactly one has it.

Take a backup first (in Neon, create a branch). Version 1 cannot read the upgraded passwords.

## Who can do what

| | Admin | Rescue Team | Volunteer | Citizen |
|---|---|---|---|---|
| Emergency requests | all | all | all | own only |
| Ask for help or log a call | yes | yes | yes | yes |
| Close a case | any | unassigned, or own team's | unassigned | no |
| Report a disaster | yes | yes | no | no |
| Assign or call off missions | yes | no | no | no |
| Teams and missions | manage | view | no | no |
| Camps | manage | view | view | view |
| Supplies | manage | view | view | no |
| Users and reports | yes | no | no | no |

Volunteers and rescue members can see citizens' phone numbers, so an administrator approves their accounts first.

## Security

- Passwords are hashed with scrypt. Sessions are random tokens in `HttpOnly`, `SameSite=Strict` cookies; the database stores only their hash.
- Every API route checks the session and role on the server.
- All SQL is parameterised, input is validated, and `CHECK` constraints back it up.
- The page escapes all user text, and a strict Content Security Policy blocks inline and third-party scripts.
- Sign-in, sign-up and the API are rate limited. Sign-in, sign-up, password and new-request counters live in the database, so they hold across restarts and several instances.
- Photos must be real JPEG, PNG or WebP files under 2 MB. The browser removes their location data before upload.
- Database TLS certificates are verified. If the database is unreachable the app refuses to start instead of losing requests.

### Going live

Set `NODE_ENV=production`, serve over HTTPS, set `TRUST_PROXY=1` behind a proxy, and leave `SEED_DEMO` off.
Without `DATABASE_URL` the app refuses to start in production, because demo mode would lose emergency requests.

**Vercel with Neon.** `vercel.json` and `serverless.js` are ready. In the Vercel project set `DATABASE_URL` (Neon's pooled
address), `ADMIN_EMAIL` and `ADMIN_PASSWORD` for Production, then run `vercel deploy --prod`. The proxy setting and HTTPS-only
cookies are automatic there. `regions` in `vercel.json` should be the one nearest to the Neon database.

## Database

Tables: `users`, `sessions`, `disasters`, `disaster_audit_log`, `requests`, `missions`, `teams`, `camps`, `supplies`, `notifications`, `rate_limits`.

```
users      1 ──< requests, sessions, notifications
teams      1 ──< users (rescue members), missions
disasters  1 ──< requests, camps, disaster_audit_log
requests   1 ──< missions
camps      1 ──< supplies
```

| Object | Purpose |
|---|---|
| `vw_disaster_summary` | Requests, resolved requests and missions per disaster |
| `vw_camp_status` | Free places and occupancy percentage |
| `vw_mission_overview` | Mission with its team, request and administrator |
| `trg_mission_sync` | Deploys and frees teams, moves the request on, notifies people |
| `trg_request_notify` | Tells admins about new requests and citizens about closed ones |
| `trg_camp_capacity_alert` | Warns admins once when a camp passes 90 % |
| `trg_disaster_audit` | Records every status change |
| `missions_one_active_per_team` | Partial unique index: a team cannot be booked twice |

The `sql/` folder holds the separate **SQL Server** version of the design, with stored procedures, for coursework. The app does not use it.

## Tests

```bash
npm test
```

They run the real API on the embedded PostgreSQL and cover access control, accounts, missions, limits, hosting and the version 1 upgrade.

## Viva preparation

**Which DBMS concepts are used?** Primary and foreign keys, `CHECK`, `UNIQUE` and `NOT NULL` constraints, joins, views, triggers, transactions, row locks, partial unique indexes and normalisation.

**How far is the design normalised?** Supplies, missions and notifications have their own tables, and teams are referenced by ID. `requests.citizen_name` is deliberately stored, because staff log calls for people without an account. `users.team_name` keeps what the person typed at sign-up until an admin approves them.

**What happens when a team is assigned?** In one transaction, the app locks the request and the team, checks that they are pending and available, and inserts the mission. `trg_mission_sync` then deploys the team, moves the request to in progress and notifies the citizen. If any step fails, everything rolls back.

**Two administrators assign the same request at once?** `SELECT ... FOR UPDATE` makes the second wait. It then sees the request is no longer pending and gets an error. The partial unique index is a second guarantee.

**Why sub-queries in `vw_disaster_summary`?** Joining requests and missions side by side multiplies the rows, so `COUNT` would be too high.
