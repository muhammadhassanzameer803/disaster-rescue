# Code structure

```
server.js              Start-up: database, port, shutdown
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
routes/
  auth.js              Sign-up, sign-in, sign-out, own account
  operations.js        Disasters, requests, missions
  resources.js         Teams, volunteers, camps, supplies, users, notifications, reports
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
- **Protect new routes with `allow(...)`.** Hiding a button in the browser protects nothing.
- **No inline scripts or `style=""`.** The Content Security Policy blocks them.
