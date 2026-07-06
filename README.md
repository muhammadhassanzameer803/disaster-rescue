# Smart Disaster Help & Rescue Management System
### DBMS Semester Project Documentation

---

## 📋 PROJECT OVERVIEW

**Project Title:** Smart Disaster Help & Rescue Management System  
**Subject:** Advanced Database Management System (DBMS)  
**Tech Stack:** Node.js, Express, PostgreSQL (Neon), HTML5, CSS3, Bootstrap 5, JavaScript

---

## 🎯 MODULES

| # | Module | Description |
|---|--------|-------------|
| 1 | Disaster Management | Add/manage disaster incidents & types |
| 2 | Emergency Requests | Citizens submit & track help requests |
| 3 | Rescue Teams | Manage teams and deploy to missions |
| 4 | Volunteer Management | Register & assign volunteer tasks |
| 5 | Relief Camp Management | Camp capacity & supplies tracking |
| 6 | Reports & Analytics | Statistics and reports from SQL Views |

---

## 🗃️ DATABASE TABLES (11 Tables)

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `Roles` | User roles lookup | RoleID, RoleName |
| `Users` | System users | UserID, Email, RoleID (FK) |
| `DisasterTypes` | Disaster categories | TypeID, TypeName, Severity |
| `DisasterIncidents` | Disaster events | IncidentID, TypeID(FK), Status |
| `RescueTeams` | Team records | TeamID, TeamLeaderID(FK) |
| `EmergencyRequests` | Citizen requests | RequestID, CitizenID(FK), AssignedTeamID(FK) |
| `Volunteers` | Volunteer profiles | VolunteerID, UserID(FK) |
| `ReliefCamps` | Camp information | CampID, IncidentID(FK), Capacity |
| `Supplies` | Camp supplies | SupplyID, CampID(FK), Quantity |
| `Missions` | Rescue operations | MissionID, TeamID(FK), RequestID(FK) |
| `Notifications` | Alerts & messages | NotificationID, UserID(FK) |
| `Reports` | Generated reports | ReportID, IncidentID(FK) |

---

## 📊 NORMALIZATION

### 1NF (First Normal Form)
- All tables have atomic (single) values in each column
- Each row is uniquely identified by a Primary Key
- No repeating groups — supplies separated into own table

### 2NF (Second Normal Form)
- All tables are in 1NF
- No partial dependencies (no composite primary keys with partial deps)
- e.g., EmergencyRequests doesn't store citizen info — only CitizenID (FK)

### 3NF (Third Normal Form)
- No transitive dependencies
- e.g., Users stores only RoleID, not role name (that's in Roles table)
- Camp manager info is in Users table, not duplicated in ReliefCamps

---

## 🔗 RELATIONSHIPS

```
Roles          1 ──< Users
Users          1 ──< EmergencyRequests (as Citizen)
Users          1 ──< RescueTeams (as Leader)
DisasterTypes  1 ──< DisasterIncidents
DisasterIncidents 1 ──< EmergencyRequests
DisasterIncidents 1 ──< ReliefCamps
DisasterIncidents 1 ──< Missions
RescueTeams    1 ──< Missions
RescueTeams    1 ──< EmergencyRequests (assigned team)
EmergencyRequests 1 ──< Missions
ReliefCamps    1 ──< Supplies
Users          1 ──< Volunteers
Users          1 ──< Notifications
```

---

## ⚙️ STORED PROCEDURES

| Procedure | Purpose |
|-----------|---------|
| `sp_AssignRescueMission` | Assigns team to request, creates mission, sends notification |
| `sp_SubmitEmergencyRequest` | Citizens submit requests, notifies all admins |
| `sp_CompleteMission` | Marks mission done, frees team, resolves request |
| `sp_GetDashboardStats` | Returns all KPIs for admin dashboard |

---

## 🔔 TRIGGERS

| Trigger | Event | Action |
|---------|-------|--------|
| `trg_MissionCreated_UpdateRequest` | After Mission INSERT | Updates request status to InProgress |
| `trg_CampCapacityAlert` | After ReliefCamps UPDATE | Sends alert when camp ≥90% full |
| `trg_DisasterStatusChange` | After DisasterIncidents UPDATE | Logs status changes to audit table |

---

## 👁️ VIEWS

| View | Purpose |
|------|---------|
| `vw_DisasterSummary` | Disaster + request + mission counts |
| `vw_EmergencyDashboard` | Requests with citizen & team details |
| `vw_CampStatus` | Camp occupancy percentages |
| `vw_VolunteerActivity` | Volunteer profiles with task counts |
| `vw_MissionOverview` | Complete mission details with joins |

---

## 🖥️ FRONTEND FILES

| File | Description |
|------|-------------|
| `frontend/login.html` | Login page with role selection |
| `frontend/dashboard.html` | Full admin dashboard (all modules) |

---

## 📁 FOLDER STRUCTURE

```
disaster-rescue-system/
├── sql/
│   ├── 01_schema.sql              ← All CREATE TABLE statements
│   ├── 02_sample_data.sql         ← INSERT sample records
│   └── 03_procedures_triggers_views.sql ← SP, Triggers, Views
│
├── frontend/
│   ├── login.html                 ← Login page
│   └── dashboard.html             ← Full dashboard
│
└── README.md                      ← This file
```

---

# Smart Disaster Rescue System 🚨

A full-stack web application for disaster incident reporting and emergency request management. Connected to **Neon PostgreSQL** for real-time data persistence.

## ✨ Features

- **Real-time Disaster Tracking**: Report and monitor disaster incidents with automatic DB persistence
- **Emergency Requests**: Citizens can submit help requests (Rescue, Medical, Food, Shelter, Water)
- **Role-Based Access**:
  - **Admin**: Full dashboard access, view all incidents and requests
  - **Citizen**: Submit emergency requests, view personal data
  - **Rescue Team / Volunteer**: View and respond to requests
- **Live Data Sync**: All data updates immediately across the dashboard
- **Automatic Port Fallback**: If port 3001 is busy, app automatically tries the next available port
- **Browser Auto-Launch**: `npm start` opens the app in your default browser automatically

## 🔧 Setup & Installation

### Step 1: Install dependencies
1. Open VS Code in this project folder.
2. Open the integrated terminal.
3. Run `npm install`.

### Step 2: Start the app
1. Run `npm start`.
2. The browser should open automatically to the login page.
3. If it does not open, visit the address shown in the terminal (for example, `http://localhost:3001` or the next available port such as `http://localhost:3003`).
4. If port `3001` is already in use, the server will automatically try the next available port.

### Step 3: Login, register, and add data
1. **Login with demo credentials:**
   - Email: `admin@rescue.pk` / Password: `admin123`
   - Or register a new account at `/register.html`
2. Click **Sign In**.
3. On the dashboard, add disasters and requests using the card buttons.
4. New data is **automatically saved to Neon DB** and shown immediately in the UI.
5. The Neon database is live: open your Neon console and refresh the relevant table page to see new rows appear without writing SQL queries manually.

### Step 4: View demo credentials (optional)
- Double-click on "Smart Disaster Rescue System" on the login page to reveal all demo credentials.

## 📊 Data Storage

All data is stored in **Neon PostgreSQL** (included in `.env`):
- **Disasters Table**: Incident reports with description, severity, affected people, location
- **Requests Table**: Emergency requests from citizens with priority and status
- **Users Table**: Admin, Citizen, Rescue Team, Volunteer accounts

The backend automatically creates and migrates all tables on startup.

## 🌐 API Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/login` | POST | Authenticate user |
| `/api/register` | POST | Create new account |
| `/api/disasters` | GET | Fetch all disasters |
| `/api/disasters` | POST | Add new disaster |
| `/api/requests` | GET | Fetch all requests |
| `/api/requests` | POST | Add new request |
| `/api/db-status` | GET | Check DB connection |

## 🔐 Demo Credentials

**Note**: Demo credentials are hidden by default. Double-click the app title on login to reveal.

- **Admin**: admin@rescue.pk / admin123
- **Citizen**: sara@citizen.pk / user123
- **Rescue**: usman@rescue.pk / rescue123

## 📁 Project Structure

```
├── frontend/
│   ├── login.html          # Login & registration UI
│   ├── dashboard.html      # Main dashboard (admin/citizen/rescue views)
│   └── register.html       # Account registration page
├── sql/
│   ├── 01_schema.sql       # Original schema (reference)
│   ├── 02_sample_data.sql  # Sample data (reference)
│   └── 03_procedures_triggers_views.sql
├── server.js               # Node.js backend with Express
├── package.json            # Dependencies & scripts
├── .env                    # Neon DB connection string
└── README.md               # This file
```

## 🚀 Key Technical Features

- **Express.js** backend with PostgreSQL (`pg` module)
- **Frontend**: Vanilla JavaScript, Bootstrap Icons, custom CSS
- **Auto-scrolling Dashboard**: Smooth scrolling for long content areas
- **Error Logging**: Console logs show all API requests/responses for debugging
- **Role-Based Views**: Different dashboard layouts for different user roles
- **Demo Mode**: App works even if Neon DB is unavailable (falls back to demo data)
- **Port Auto-Fallback**: Automatically finds next free port if default is busy

## 🔍 Troubleshooting

### Issue: Server won't start
- Check if another app is using port 3001
- The server will automatically try port 3002, 3003, etc.
- Check `.env` file exists with `DATABASE_URL`

### Issue: Data not persisting
- Check browser console (F12) for error messages
- Verify `.env` has valid Neon connection string
- Check server logs in terminal for DB errors
- Make sure you're clicking "Submit" or "Add" buttons (not just closing modals)

### Issue: Citizens/Volunteers see admin dashboard
- This is fixed! Role-based views are now active
- Data is stored in `localStorage` on first login
- Clear browser cache if old behavior persists: Ctrl+Shift+Delete

## 📝 Notes

- All timestamps are in UTC timezone
- All data persists in Neon PostgreSQL
- Browser must support ES6+ JavaScript
- Responsive design works on desktop, tablet, mobile

## 🎯 Next Steps (Optional)

- Add mission/team assignment UI
- Implement real-time notifications
- Add file upload for incident photos
- Create mobile app version

---

**Built with ❤️ for disaster response management**

---

## 🎓 VIVA PREPARATION

**Q: What DBMS concepts did you implement?**  
A: Primary Keys, Foreign Keys, Constraints (CHECK, UNIQUE, NOT NULL), Joins (INNER, LEFT), Stored Procedures with transactions, Triggers (AFTER INSERT/UPDATE), Views (virtual tables), Normalization (1NF, 2NF, 3NF), ER Diagram, Relational Schema.

**Q: Explain your stored procedure sp_AssignRescueMission?**  
A: It validates the request is Pending, checks the team is Available, then uses a transaction to update the request status, mark the team as Deployed, create a Mission record, and send a notification to the citizen — all atomically.

**Q: What does your trigger do?**  
A: `trg_MissionCreated_UpdateRequest` fires AFTER a new Mission is inserted. It automatically updates the related EmergencyRequest status from 'Assigned' to 'InProgress'. This keeps data consistent without manual updates.

**Q: Explain your Views?**  
A: Views are saved SELECT queries that act like virtual tables. `vw_DisasterSummary` joins DisasterIncidents, DisasterTypes, Users, EmergencyRequests, and Missions to give a complete picture. Useful for reports without writing complex JOINs every time.

---

*Developed for Advanced DBMS Semester Project*
