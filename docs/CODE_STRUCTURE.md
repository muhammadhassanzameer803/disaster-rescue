# Code structure

```
server.js              Start-up: database, port, shutdown
serverless.js          Entry point on Vercel (vercel.json points to it)
app.js                 Builds the Express app (also used by the tests)
config.js              The only file that reads environment variables
constants.js           Allowed values for types, statuses and roles
db/
  index.js             PostgreSQL or embedded PGlite behind one interface
  seed.js              First admin, legacy password upgrade, demo data
  migrations/*.sql     Schema, views and triggers, applied once in name order
middleware/
  auth.js              Sessions, sign-in checks, role checks
  security.js          Headers, cross-site protection, rate limits, error responses
  rate-store.js        Rate-limit counters kept in the database
routes/
  auth.js              Sign-up, sign-in, sign-out, own account
  lists.js             Everything the app reads, and which role may read it
  operations.js        Changes to disasters, requests, missions
  resources.js         Changes to teams, camps, supplies, users, notifications
utils/                 Validation, password hashing, logging
frontend/
  css/app.css          Design tokens (light and dark) and components
  js/ui.js             Escaping templates, API client, dialogs, toasts
  js/dashboard.js      Pages and actions of the signed-in app
test/                  API and upgrade tests
sql/                   SQL Server version for coursework, not used by the app
```

## Rules to keep

- **Change the database with a new migration file.** Applied files never run again, so editing one has no effect on existing databases.
- **Pass values to SQL as parameters.** Never join user input into a query string.
- **Build HTML with the `html` template tag.** It escapes every value.
- **Add a new list to `LISTS` in `routes/lists.js`** with the roles that may read it. `/api/data` then includes it.
- **Protect new routes with `allow(...)`.** Hiding a button in the browser protects nothing.
- **No inline scripts or `style=""`.** The Content Security Policy blocks them.
