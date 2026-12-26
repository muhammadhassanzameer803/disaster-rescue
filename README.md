# Smart Disaster Help & Rescue Management System

Citizens ask for help, administrators send a rescue team, and everyone sees where things stand.
Built for the Advanced DBMS semester project with Node.js, Express and PostgreSQL.

[![Tests](https://github.com/muhammadhassanzameer803/disaster-rescue/actions/workflows/test.yml/badge.svg)](https://github.com/muhammadhassanzameer803/disaster-rescue/actions/workflows/test.yml)

**[Open the live site](https://disaster-rescue-umber.vercel.app)** (hosted on Vercel, database on Neon). To look around with sample data, [run it on your computer](#run-it).

![Administrator dashboard with urgent requests and relief camps](docs/screenshots/dashboard.png)

| Missions | Reports |
|---|---|
| ![Missions page](docs/screenshots/missions.png) | ![Reports page](docs/screenshots/reports.png) |

| A citizen on a phone | Requests on a phone |
|---|---|
| <img src="docs/screenshots/citizen-phone.png" alt="Citizen page on a phone" width="260"> | <img src="docs/screenshots/requests-phone.png" alt="Requests on a phone" width="260"> |

*The screenshots show sample data.*

## What it does

- **Citizens** ask for help, add their position and follow the request until it is closed.
- **Administrators** assign rescue teams, manage camps and supplies, approve accounts and read reports.
- **Rescue teams** see their mission and close the case with a note and a photo.
- **Volunteers** say when they are available and help with requests nobody has taken yet.
- **The database** does its share: triggers deploy and free teams, warn about full camps and record every status change.

**Built with:** Node.js, Express, PostgreSQL (Neon), plain HTML, CSS and JavaScript, Vercel.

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
address), `ADMIN_EMAIL` and `ADMIN_PASSWORD` for Production, then deploy.
The proxy setting and HTTPS-only cookies are automatic there. `regions` in `vercel.json` should be the one
nearest to the Neon database.

The Vercel project is connected to this repository, so every push to `main` updates the live site by itself.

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

GitHub runs them on every push to `main` and on every pull request.

## More

- [Code structure and rules](docs/CODE_STRUCTURE.md)
- [Viva preparation](docs/VIVA.md)
