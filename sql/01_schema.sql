-- ============================================================
-- SMART DISASTER HELP & RESCUE MANAGEMENT SYSTEM
-- Database Schema - SQL Server
-- Semester Project - Advanced DBMS
-- ============================================================

-- Create Database
CREATE DATABASE DisasterRescueDB;
GO
USE DisasterRescueDB;
GO

-- ============================================================
-- TABLE 1: Roles (Lookup Table - 1NF)
-- ============================================================
CREATE TABLE Roles (
    RoleID      INT IDENTITY(1,1) PRIMARY KEY,
    RoleName    VARCHAR(50) NOT NULL UNIQUE,       -- Admin, Citizen, RescueTeam, Volunteer
    Description VARCHAR(255),
    CreatedAt   DATETIME DEFAULT GETDATE()
);

-- ============================================================
-- TABLE 2: Users (3NF - no partial or transitive dependency)
-- ============================================================
CREATE TABLE Users (
    UserID      INT IDENTITY(1,1) PRIMARY KEY,
    FullName    VARCHAR(100) NOT NULL,
    Email       VARCHAR(150) NOT NULL UNIQUE,
    Phone       VARCHAR(20),
    PasswordHash VARCHAR(256) NOT NULL,
    RoleID      INT NOT NULL,
    IsActive    BIT DEFAULT 1,
    CreatedAt   DATETIME DEFAULT GETDATE(),
    -- Foreign Key
    CONSTRAINT FK_Users_Roles FOREIGN KEY (RoleID) REFERENCES Roles(RoleID),
    -- Constraints
    CONSTRAINT CHK_Email CHECK (Email LIKE '%@%.%'),
    CONSTRAINT CHK_Phone CHECK (LEN(Phone) >= 10)
);

-- ============================================================
-- TABLE 3: DisasterTypes (Lookup)
-- ============================================================
CREATE TABLE DisasterTypes (
    TypeID      INT IDENTITY(1,1) PRIMARY KEY,
    TypeName    VARCHAR(100) NOT NULL UNIQUE,      -- Flood, Earthquake, Fire, Cyclone
    Severity    VARCHAR(20) CHECK (Severity IN ('Low','Medium','High','Critical')),
    IconClass   VARCHAR(50)
);

-- ============================================================
-- TABLE 4: DisasterIncidents (Core Table - 3NF)
-- ============================================================
CREATE TABLE DisasterIncidents (
    IncidentID      INT IDENTITY(1,1) PRIMARY KEY,
    TypeID          INT NOT NULL,
    Title           VARCHAR(200) NOT NULL,
    Description     TEXT,
    Location        VARCHAR(200) NOT NULL,
    Latitude        DECIMAL(10,7),
    Longitude       DECIMAL(10,7),
    AffectedArea    VARCHAR(200),
    AffectedPeople  INT DEFAULT 0,
    Status          VARCHAR(30) DEFAULT 'Active'
                    CHECK (Status IN ('Active','Contained','Resolved','Closed')),
    Severity        VARCHAR(20) CHECK (Severity IN ('Low','Medium','High','Critical')),
    ReportedBy      INT,                           -- FK to Users
    StartDate       DATETIME DEFAULT GETDATE(),
    EndDate         DATETIME,
    CreatedAt       DATETIME DEFAULT GETDATE(),
    -- Foreign Keys
    CONSTRAINT FK_Incidents_Type    FOREIGN KEY (TypeID)     REFERENCES DisasterTypes(TypeID),
    CONSTRAINT FK_Incidents_User    FOREIGN KEY (ReportedBy) REFERENCES Users(UserID)
);

-- ============================================================
-- TABLE 5: RescueTeams (3NF)
-- ============================================================
CREATE TABLE RescueTeams (
    TeamID          INT IDENTITY(1,1) PRIMARY KEY,
    TeamName        VARCHAR(100) NOT NULL UNIQUE,
    TeamLeaderID    INT,                           -- FK to Users
    Specialization  VARCHAR(100),                  -- Medical, Fire, Flood, Search
    ContactNumber   VARCHAR(20),
    TotalMembers    INT DEFAULT 0,
    Status          VARCHAR(30) DEFAULT 'Available'
                    CHECK (Status IN ('Available','Deployed','Off-Duty','Training')),
    Location        VARCHAR(200),
    CreatedAt       DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_Teams_Leader FOREIGN KEY (TeamLeaderID) REFERENCES Users(UserID)
);

-- ============================================================
-- TABLE 6: EmergencyRequests (3NF)
-- ============================================================
CREATE TABLE EmergencyRequests (
    RequestID       INT IDENTITY(1,1) PRIMARY KEY,
    CitizenID       INT NOT NULL,                  -- FK to Users
    IncidentID      INT,                           -- FK to DisasterIncidents
    RequestType     VARCHAR(100),                  -- Medical, Food, Rescue, Shelter
    Description     TEXT NOT NULL,
    Location        VARCHAR(200) NOT NULL,
    Priority        VARCHAR(20) DEFAULT 'Medium'
                    CHECK (Priority IN ('Low','Medium','High','Critical')),
    Status          VARCHAR(30) DEFAULT 'Pending'
                    CHECK (Status IN ('Pending','Assigned','InProgress','Resolved','Cancelled')),
    AssignedTeamID  INT,                           -- FK to RescueTeams
    RequestedAt     DATETIME DEFAULT GETDATE(),
    ResolvedAt      DATETIME,
    Notes           TEXT,
    CONSTRAINT FK_Req_Citizen   FOREIGN KEY (CitizenID)      REFERENCES Users(UserID),
    CONSTRAINT FK_Req_Incident  FOREIGN KEY (IncidentID)     REFERENCES DisasterIncidents(IncidentID),
    CONSTRAINT FK_Req_Team      FOREIGN KEY (AssignedTeamID) REFERENCES RescueTeams(TeamID)
);

-- ============================================================
-- TABLE 7: Volunteers (3NF)
-- ============================================================
CREATE TABLE Volunteers (
    VolunteerID     INT IDENTITY(1,1) PRIMARY KEY,
    UserID          INT NOT NULL UNIQUE,           -- FK to Users
    Skills          VARCHAR(300),                  -- First Aid, Driving, Swimming
    Availability    VARCHAR(30) DEFAULT 'Available'
                    CHECK (Availability IN ('Available','Busy','Off-Duty')),
    AssignedTaskID  INT,
    RegistrationDate DATETIME DEFAULT GETDATE(),
    TotalTasksDone  INT DEFAULT 0,
    CONSTRAINT FK_Vol_User FOREIGN KEY (UserID) REFERENCES Users(UserID)
);

-- ============================================================
-- TABLE 8: ReliefCamps (3NF)
-- ============================================================
CREATE TABLE ReliefCamps (
    CampID          INT IDENTITY(1,1) PRIMARY KEY,
    CampName        VARCHAR(150) NOT NULL,
    Location        VARCHAR(200) NOT NULL,
    IncidentID      INT,                           -- Related disaster
    TotalCapacity   INT NOT NULL,
    CurrentOccupancy INT DEFAULT 0,
    ManagerID       INT,                           -- FK to Users
    Status          VARCHAR(30) DEFAULT 'Active'
                    CHECK (Status IN ('Active','Full','Closed')),
    OpenedDate      DATETIME DEFAULT GETDATE(),
    ClosedDate      DATETIME,
    CONSTRAINT FK_Camp_Incident FOREIGN KEY (IncidentID) REFERENCES DisasterIncidents(IncidentID),
    CONSTRAINT FK_Camp_Manager  FOREIGN KEY (ManagerID)  REFERENCES Users(UserID),
    CONSTRAINT CHK_Capacity     CHECK (CurrentOccupancy <= TotalCapacity)
);

-- ============================================================
-- TABLE 9: Supplies (3NF - linked to ReliefCamps)
-- ============================================================
CREATE TABLE Supplies (
    SupplyID        INT IDENTITY(1,1) PRIMARY KEY,
    CampID          INT NOT NULL,
    SupplyType      VARCHAR(100),                  -- Food, Medicine, Water, Clothing
    ItemName        VARCHAR(150) NOT NULL,
    Quantity        INT NOT NULL CHECK (Quantity >= 0),
    Unit            VARCHAR(30),                   -- KG, Liters, Units, Boxes
    LastUpdated     DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_Supply_Camp FOREIGN KEY (CampID) REFERENCES ReliefCamps(CampID)
);

-- ============================================================
-- TABLE 10: Missions (3NF)
-- ============================================================
CREATE TABLE Missions (
    MissionID       INT IDENTITY(1,1) PRIMARY KEY,
    MissionName     VARCHAR(200) NOT NULL,
    RequestID       INT,                           -- FK to EmergencyRequests
    TeamID          INT NOT NULL,                  -- FK to RescueTeams
    IncidentID      INT,
    AssignedBy      INT,                           -- Admin UserID
    Status          VARCHAR(30) DEFAULT 'Pending'
                    CHECK (Status IN ('Pending','Active','Completed','Failed','Cancelled')),
    StartTime       DATETIME,
    EndTime         DATETIME,
    Notes           TEXT,
    CreatedAt       DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_Mission_Request  FOREIGN KEY (RequestID)  REFERENCES EmergencyRequests(RequestID),
    CONSTRAINT FK_Mission_Team     FOREIGN KEY (TeamID)     REFERENCES RescueTeams(TeamID),
    CONSTRAINT FK_Mission_Incident FOREIGN KEY (IncidentID) REFERENCES DisasterIncidents(IncidentID),
    CONSTRAINT FK_Mission_Admin    FOREIGN KEY (AssignedBy) REFERENCES Users(UserID)
);

-- ============================================================
-- TABLE 11: Notifications (3NF)
-- ============================================================
CREATE TABLE Notifications (
    NotificationID  INT IDENTITY(1,1) PRIMARY KEY,
    UserID          INT NOT NULL,
    Title           VARCHAR(200) NOT NULL,
    Message         TEXT NOT NULL,
    Type            VARCHAR(50),                   -- Alert, Info, Warning, Success
    IsRead          BIT DEFAULT 0,
    CreatedAt       DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_Notif_User FOREIGN KEY (UserID) REFERENCES Users(UserID)
);

-- ============================================================
-- TABLE 12: Reports (3NF)
-- ============================================================
CREATE TABLE Reports (
    ReportID        INT IDENTITY(1,1) PRIMARY KEY,
    ReportTitle     VARCHAR(200) NOT NULL,
    ReportType      VARCHAR(100),                  -- Disaster, Mission, Volunteer, Camp
    GeneratedBy     INT,                           -- Admin UserID
    IncidentID      INT,
    ReportData      TEXT,                          -- JSON or Summary
    GeneratedAt     DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_Report_User     FOREIGN KEY (GeneratedBy) REFERENCES Users(UserID),
    CONSTRAINT FK_Report_Incident FOREIGN KEY (IncidentID)  REFERENCES DisasterIncidents(IncidentID)
);

PRINT 'All tables created successfully!';
GO
