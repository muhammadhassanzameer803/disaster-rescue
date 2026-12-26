# Viva preparation

**Which DBMS concepts are used?** Primary and foreign keys, `CHECK`, `UNIQUE` and `NOT NULL` constraints, joins, views, triggers, transactions, row locks, partial unique indexes and normalisation.

**How far is the design normalised?** Supplies, missions and notifications have their own tables, and teams are referenced by ID. `requests.citizen_name` is deliberately stored, because staff log calls for people without an account. `users.team_name` keeps what the person typed at sign-up until an admin approves them.

**What happens when a team is assigned?** In one transaction, the app locks the request and the team, checks that they are pending and available, and inserts the mission. `trg_mission_sync` then deploys the team, moves the request to in progress and notifies the citizen. If any step fails, everything rolls back.

**Two administrators assign the same request at once?** `SELECT ... FOR UPDATE` makes the second wait. It then sees the request is no longer pending and gets an error. The partial unique index is a second guarantee.

**Why sub-queries in `vw_disaster_summary`?** Joining requests and missions side by side multiplies the rows, so `COUNT` would be too high.
