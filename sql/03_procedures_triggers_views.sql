-- ============================================================
-- STORED PROCEDURES, TRIGGERS & VIEWS
-- Smart Disaster Rescue System
-- Run AFTER 02_sample_data.sql
-- ============================================================

USE DisasterRescueDB;
GO

-- ============================================================
-- VIEW 1: Disaster Summary Report
-- ============================================================
CREATE VIEW vw_DisasterSummary AS
SELECT
    di.IncidentID,
    di.Title,
    dt.TypeName          AS DisasterType,
    di.Location,
    di.AffectedPeople,
    di.Status,
    di.Severity,
    u.FullName           AS ReportedBy,
    di.StartDate,
    -- DISTINCT: the two joins multiply rows
    COUNT(DISTINCT er.RequestID) AS TotalRequests,
    COUNT(DISTINCT m.MissionID)  AS TotalMissions
FROM DisasterIncidents di
JOIN DisasterTypes     dt ON di.TypeID     = dt.TypeID
LEFT JOIN Users         u  ON di.ReportedBy = u.UserID
LEFT JOIN EmergencyRequests er ON er.IncidentID = di.IncidentID
LEFT JOIN Missions      m  ON m.IncidentID  = di.IncidentID
GROUP BY
    di.IncidentID, di.Title, dt.TypeName, di.Location,
    di.AffectedPeople, di.Status, di.Severity,
    u.FullName, di.StartDate;
GO

-- ============================================================
-- VIEW 2: Emergency Request Dashboard
-- ============================================================
CREATE VIEW vw_EmergencyDashboard AS
SELECT
    er.RequestID,
    u.FullName         AS CitizenName,
    u.Phone            AS CitizenPhone,
    er.RequestType,
    er.Description,
    er.Location,
    er.Priority,
    er.Status,
    rt.TeamName        AS AssignedTeam,
    di.Title           AS DisasterIncident,
    er.RequestedAt,
    er.ResolvedAt
FROM EmergencyRequests er
JOIN Users               u  ON er.CitizenID     = u.UserID
LEFT JOIN RescueTeams    rt ON er.AssignedTeamID = rt.TeamID
LEFT JOIN DisasterIncidents di ON er.IncidentID  = di.IncidentID;
GO

-- ============================================================
-- VIEW 3: Relief Camp Status View
-- ============================================================
CREATE VIEW vw_CampStatus AS
SELECT
    rc.CampID,
    rc.CampName,
    rc.Location,
    rc.TotalCapacity,
    rc.CurrentOccupancy,
    (rc.TotalCapacity - rc.CurrentOccupancy) AS AvailableSpace,
    CAST(rc.CurrentOccupancy * 100.0 / rc.TotalCapacity AS DECIMAL(5,2)) AS OccupancyPercent,
    rc.Status,
    u.FullName  AS Manager,
    di.Title    AS RelatedDisaster
FROM ReliefCamps rc
LEFT JOIN Users             u  ON rc.ManagerID  = u.UserID
LEFT JOIN DisasterIncidents di ON rc.IncidentID = di.IncidentID;
GO

-- ============================================================
-- VIEW 4: Volunteer Activity Report
-- ============================================================
CREATE VIEW vw_VolunteerActivity AS
SELECT
    v.VolunteerID,
    u.FullName      AS VolunteerName,
    u.Email,
    u.Phone,
    v.Skills,
    v.Availability,
    v.TotalTasksDone,
    v.RegistrationDate
FROM Volunteers v
JOIN Users u ON v.UserID = u.UserID;
GO

-- ============================================================
-- VIEW 5: Mission Status Overview (JOIN example)
-- ============================================================
CREATE VIEW vw_MissionOverview AS
SELECT
    m.MissionID,
    m.MissionName,
    rt.TeamName,
    rt.Specialization,
    er.RequestType,
    er.Location      AS RequestLocation,
    di.Title         AS Incident,
    u.FullName       AS AssignedByAdmin,
    m.Status,
    m.StartTime,
    m.EndTime
FROM Missions m
JOIN RescueTeams            rt ON m.TeamID     = rt.TeamID
LEFT JOIN EmergencyRequests er ON m.RequestID  = er.RequestID
LEFT JOIN DisasterIncidents di ON m.IncidentID = di.IncidentID
LEFT JOIN Users              u ON m.AssignedBy = u.UserID;
GO

PRINT 'Views created!';
GO

-- ============================================================
-- STORED PROCEDURE 1: Assign Rescue Mission
-- Assigns a rescue team to an emergency request and creates mission
-- ============================================================
CREATE PROCEDURE sp_AssignRescueMission
    @RequestID    INT,
    @TeamID       INT,
    @AdminID      INT,
    @MissionName  VARCHAR(200)
AS
BEGIN
    SET NOCOUNT ON;

    -- Check if request exists and is pending
    IF NOT EXISTS (SELECT 1 FROM EmergencyRequests WHERE RequestID = @RequestID AND Status = 'Pending')
    BEGIN
        RAISERROR('Request not found or not in Pending status.', 16, 1);
        RETURN;
    END

    -- Check if team is available
    IF NOT EXISTS (SELECT 1 FROM RescueTeams WHERE TeamID = @TeamID AND Status = 'Available')
    BEGIN
        RAISERROR('Selected rescue team is not available.', 16, 1);
        RETURN;
    END

    BEGIN TRANSACTION;
    BEGIN TRY
        -- 1. Update request status and assign team
        UPDATE EmergencyRequests
        SET Status = 'Assigned', AssignedTeamID = @TeamID
        WHERE RequestID = @RequestID;

        -- 2. Update team status to Deployed
        UPDATE RescueTeams
        SET Status = 'Deployed'
        WHERE TeamID = @TeamID;

        -- 3. Create a mission record
        INSERT INTO Missions (MissionName, RequestID, TeamID, AssignedBy, Status, StartTime)
        SELECT
            @MissionName,
            @RequestID,
            @TeamID,
            @AdminID,
            'Active',
            GETDATE();

        -- 4. Notify the citizen
        INSERT INTO Notifications (UserID, Title, Message, Type)
        SELECT
            er.CitizenID,
            'Rescue Team Assigned',
            'Your request has been assigned to ' + rt.TeamName + '. Help is on the way!',
            'Success'
        FROM EmergencyRequests er
        JOIN RescueTeams rt ON rt.TeamID = @TeamID
        WHERE er.RequestID = @RequestID;

        COMMIT TRANSACTION;
        PRINT 'Mission assigned successfully!';
    END TRY
    BEGIN CATCH
        ROLLBACK TRANSACTION;
        DECLARE @ErrMsg VARCHAR(500) = ERROR_MESSAGE();
        RAISERROR(@ErrMsg, 16, 1);
    END CATCH
END;
GO

-- ============================================================
-- STORED PROCEDURE 2: Register Citizen & Send Help Request
-- ============================================================
CREATE PROCEDURE sp_SubmitEmergencyRequest
    @CitizenID   INT,
    @IncidentID  INT = NULL,
    @RequestType VARCHAR(100),
    @Description TEXT,
    @Location    VARCHAR(200),
    @Priority    VARCHAR(20) = 'Medium'
AS
BEGIN
    SET NOCOUNT ON;

    -- Validate citizen exists
    IF NOT EXISTS (SELECT 1 FROM Users WHERE UserID = @CitizenID AND RoleID = 2)
    BEGIN
        RAISERROR('Citizen not found.', 16, 1);
        RETURN;
    END

    -- Insert emergency request
    INSERT INTO EmergencyRequests
        (CitizenID, IncidentID, RequestType, Description, Location, Priority, Status)
    VALUES
        (@CitizenID, @IncidentID, @RequestType, @Description, @Location, @Priority, 'Pending');

    DECLARE @NewRequestID INT = SCOPE_IDENTITY();

    -- Notify all admins
    INSERT INTO Notifications (UserID, Title, Message, Type)
    SELECT UserID,
           'New Emergency Request',
           'A ' + @Priority + ' priority ' + @RequestType + ' request has been submitted from ' + @Location,
           CASE WHEN @Priority IN ('High','Critical') THEN 'Alert' ELSE 'Info' END
    FROM Users WHERE RoleID = 1;

    SELECT @NewRequestID AS NewRequestID;
    PRINT 'Emergency request submitted!';
END;
GO

-- ============================================================
-- STORED PROCEDURE 3: Complete Mission
-- ============================================================
CREATE PROCEDURE sp_CompleteMission
    @MissionID INT,
    @Notes     TEXT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @TeamID INT, @RequestID INT;
    SELECT @TeamID = TeamID, @RequestID = RequestID
    FROM Missions WHERE MissionID = @MissionID;

    IF NOT EXISTS (SELECT 1 FROM Missions WHERE MissionID = @MissionID AND Status = 'Active')
    BEGIN
        RAISERROR('Active mission not found.', 16, 1);
        RETURN;
    END

    BEGIN TRANSACTION;
    BEGIN TRY
        -- Update mission
        UPDATE Missions
        SET Status = 'Completed', EndTime = GETDATE(), Notes = @Notes
        WHERE MissionID = @MissionID;

        -- Free up the rescue team
        UPDATE RescueTeams SET Status = 'Available' WHERE TeamID = @TeamID;

        -- Resolve the emergency request
        IF @RequestID IS NOT NULL
        BEGIN
            UPDATE EmergencyRequests
            SET Status = 'Resolved', ResolvedAt = GETDATE()
            WHERE RequestID = @RequestID;
        END

        COMMIT TRANSACTION;
        PRINT 'Mission completed successfully!';
    END TRY
    BEGIN CATCH
        ROLLBACK TRANSACTION;
        -- RAISERROR does not accept a function call, so re-raise the original error
        THROW;
    END CATCH
END;
GO

-- ============================================================
-- STORED PROCEDURE 4: Get Dashboard Statistics
-- ============================================================
CREATE PROCEDURE sp_GetDashboardStats
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        (SELECT COUNT(*) FROM DisasterIncidents WHERE Status = 'Active')   AS ActiveDisasters,
        (SELECT COUNT(*) FROM EmergencyRequests  WHERE Status = 'Pending') AS PendingRequests,
        (SELECT COUNT(*) FROM Missions           WHERE Status = 'Active')  AS ActiveMissions,
        (SELECT COUNT(*) FROM Volunteers         WHERE Availability = 'Available') AS AvailableVolunteers,
        (SELECT SUM(AffectedPeople) FROM DisasterIncidents WHERE Status IN ('Active','Contained')) AS TotalAffected,
        (SELECT COUNT(*) FROM ReliefCamps        WHERE Status = 'Active')  AS ActiveCamps,
        (SELECT SUM(CurrentOccupancy) FROM ReliefCamps WHERE Status='Active') AS TotalCampOccupancy,
        (SELECT COUNT(*) FROM RescueTeams        WHERE Status = 'Available') AS TeamsAvailable;
END;
GO

PRINT 'Stored Procedures created!';
GO

-- ============================================================
-- TRIGGER 1: Auto-update Request Status when Mission Created
-- ============================================================
CREATE TRIGGER trg_MissionCreated_UpdateRequest
ON Missions
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    -- When a mission is inserted, update related request to InProgress
    UPDATE EmergencyRequests
    SET Status = 'InProgress'
    FROM EmergencyRequests er
    JOIN inserted i ON er.RequestID = i.RequestID
    WHERE er.Status = 'Assigned';

    PRINT 'Trigger: Request status updated to InProgress';
END;
GO

-- ============================================================
-- TRIGGER 2: Auto Notification when Camp reaches 90% capacity
-- ============================================================
CREATE TRIGGER trg_CampCapacityAlert
ON ReliefCamps
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO Notifications (UserID, Title, Message, Type)
    SELECT
        u.UserID,
        'Camp Capacity Alert',
        'Relief camp "' + i.CampName + '" is at ' +
        CAST(CAST(i.CurrentOccupancy * 100.0 / i.TotalCapacity AS INT) AS VARCHAR) + '% capacity!',
        'Warning'
    FROM inserted i
    CROSS JOIN Users u
    WHERE u.RoleID = 1   -- Notify all admins
      AND i.CurrentOccupancy * 100.0 / i.TotalCapacity >= 90
      AND EXISTS (
          SELECT 1 FROM deleted d
          WHERE d.CampID = i.CampID
            AND d.CurrentOccupancy * 100.0 / d.TotalCapacity < 90
      );
END;
GO

-- ============================================================
-- TRIGGER 3: Log when Disaster Incident Status Changes
-- ============================================================
CREATE TABLE DisasterAuditLog (
    LogID       INT IDENTITY(1,1) PRIMARY KEY,
    IncidentID  INT,
    OldStatus   VARCHAR(30),
    NewStatus   VARCHAR(30),
    ChangedAt   DATETIME DEFAULT GETDATE()
);
GO

CREATE TRIGGER trg_DisasterStatusChange
ON DisasterIncidents
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO DisasterAuditLog (IncidentID, OldStatus, NewStatus)
    SELECT i.IncidentID, d.Status, i.Status
    FROM inserted i
    JOIN deleted  d ON i.IncidentID = d.IncidentID
    WHERE i.Status <> d.Status;
END;
GO

PRINT 'Triggers created!';
GO

-- ============================================================
-- USEFUL JOIN QUERIES (for viva demonstration)
-- ============================================================

-- Q1: List all active emergency requests with citizen and team info
SELECT
    er.RequestID,
    u.FullName  AS Citizen,
    er.RequestType,
    er.Priority,
    er.Status,
    rt.TeamName AS AssignedTeam,
    er.Location
FROM EmergencyRequests er
JOIN Users          u  ON er.CitizenID     = u.UserID
LEFT JOIN RescueTeams rt ON er.AssignedTeamID = rt.TeamID
WHERE er.Status <> 'Resolved'
ORDER BY
    CASE er.Priority WHEN 'Critical' THEN 1
                     WHEN 'High'     THEN 2
                     WHEN 'Medium'   THEN 3
                     ELSE 4 END;

-- Q2: Disaster type with request counts (GROUP BY + JOIN)
SELECT
    dt.TypeName,
    COUNT(di.IncidentID) AS TotalIncidents,
    SUM(di.AffectedPeople) AS TotalAffected,
    SUM(er.Requests) AS TotalRequests
FROM DisasterTypes dt
LEFT JOIN DisasterIncidents di ON dt.TypeID     = di.TypeID
LEFT JOIN (SELECT IncidentID, COUNT(*) AS Requests          -- counted first, so
           FROM EmergencyRequests GROUP BY IncidentID) er   -- people are not summed twice
       ON di.IncidentID = er.IncidentID
GROUP BY dt.TypeName
ORDER BY TotalAffected DESC;

-- Q3: Camp occupancy overview
SELECT * FROM vw_CampStatus ORDER BY OccupancyPercent DESC;

-- Q4: Full mission details
SELECT * FROM vw_MissionOverview ORDER BY MissionID DESC;

PRINT 'All SQL objects created successfully!';
GO
