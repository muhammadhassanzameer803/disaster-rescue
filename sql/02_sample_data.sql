-- ============================================================
-- SAMPLE DATA - Smart Disaster Rescue System
-- Run AFTER 01_schema.sql
-- ============================================================

USE DisasterRescueDB;
GO

-- ============================================================
-- Roles
-- ============================================================
INSERT INTO Roles (RoleName, Description) VALUES
('Admin',      'System administrator with full access'),
('Citizen',    'General public who can submit help requests'),
('RescueTeam', 'Rescue team member managing missions'),
('Volunteer',  'Community volunteer helping in relief operations');

-- ============================================================
-- Users (Passwords are hashed representations)
-- ============================================================
INSERT INTO Users (FullName, Email, Phone, PasswordHash, RoleID) VALUES
('Ahmed Hassan',    'admin@rescue.pk',      '03001234567', 'hash_admin123',   1),
('Sara Malik',      'sara@citizen.pk',      '03111234567', 'hash_sara456',    2),
('Ali Raza',        'ali@citizen.pk',       '03211234567', 'hash_ali789',     2),
('Usman Khan',      'usman@rescue.pk',      '03311234567', 'hash_usman321',   3),
('Fatima Noor',     'fatima@rescue.pk',     '03411234567', 'hash_fatima654',  3),
('Zara Ahmed',      'zara@volunteer.pk',    '03511234567', 'hash_zara987',    4),
('Bilal Shah',      'bilal@volunteer.pk',   '03611234567', 'hash_bilal147',   4),
('Hina Qureshi',    'hina@citizen.pk',      '03711234567', 'hash_hina258',    2),
('Omar Farooq',     'omar@rescue.pk',       '03811234567', 'hash_omar369',    3),
('Nadia Siddiqui',  'nadia@volunteer.pk',   '03911234567', 'hash_nadia741',   4);

-- ============================================================
-- Disaster Types
-- ============================================================
INSERT INTO DisasterTypes (TypeName, Severity, IconClass) VALUES
('Flood',        'High',     'bi-water'),
('Earthquake',   'Critical', 'bi-exclamation-triangle'),
('Fire',         'High',     'bi-fire'),
('Cyclone',      'Critical', 'bi-tornado'),
('Landslide',    'Medium',   'bi-layers'),
('Drought',      'Medium',   'bi-sun'),
('Industrial Accident', 'High', 'bi-gear');

-- ============================================================
-- Disaster Incidents
-- ============================================================
INSERT INTO DisasterIncidents (TypeID, Title, Description, Location, AffectedArea, AffectedPeople, Status, Severity, ReportedBy, StartDate) VALUES
(1, 'Sindh River Flooding 2024',    'Major flooding due to monsoon rains in Sindh region',       'Sindh, Pakistan',       'Sukkur, Larkana', 15000, 'Active',    'Critical', 1, '2024-08-15'),
(2, 'Balochistan Earthquake',       'Magnitude 6.2 earthquake hit northern Balochistan',          'Quetta, Balochistan',   'Ziarat, Mastung', 8000,  'Contained', 'High',     1, '2024-07-22'),
(3, 'Karachi Factory Fire',         'Chemical factory caught fire spreading to residential area', 'SITE Area, Karachi',    'SITE Industrial', 500,   'Resolved',  'High',     2, '2024-09-05'),
(1, 'KPK Flash Floods',             'Heavy rainfall caused flash floods in multiple districts',   'Swat, KPK',             'Mingora, Kalam',  12000, 'Active',    'Critical', 1, '2024-08-28'),
(5, 'Chitral Landslide',            'Landslide blocked main road and damaged houses',             'Chitral, KPK',          'Upper Chitral',   200,   'Active',    'Medium',   3, '2024-09-10');

-- ============================================================
-- Rescue Teams
-- ============================================================
INSERT INTO RescueTeams (TeamName, TeamLeaderID, Specialization, ContactNumber, TotalMembers, Status, Location) VALUES
('Alpha Rescue Unit',    4, 'Flood & Water Rescue',    '03001110001', 12, 'Deployed',  'Sukkur, Sindh'),
('Bravo Medical Team',   5, 'Medical & First Aid',     '03001110002', 8,  'Available', 'Islamabad'),
('Charlie Fire Squad',   9, 'Fire Fighting',            '03001110003', 15, 'Available', 'Karachi'),
('Delta Search Team',    4, 'Search & Rescue',          '03001110004', 10, 'Deployed',  'Swat, KPK'),
('Echo Relief Team',     5, 'General Relief',           '03001110005', 6,  'Available', 'Lahore');

-- ============================================================
-- Emergency Requests
-- ============================================================
INSERT INTO EmergencyRequests (CitizenID, IncidentID, RequestType, Description, Location, Priority, Status, AssignedTeamID) VALUES
(2, 1, 'Rescue',  'Family of 5 stranded on rooftop, need immediate evacuation',    'Street 5, Sukkur',       'Critical', 'InProgress', 1),
(3, 1, 'Medical', 'Elderly man with heart condition needs urgent medical attention', 'Village Khanpur, Sindh', 'High',     'Assigned',   2),
(8, 2, 'Shelter', 'House collapsed, 3 families need temporary shelter',             'Ziarat, Balochistan',    'High',     'Resolved',   5),
(2, 4, 'Food',    'Village of 50 people cut off from food supply for 3 days',      'Kalam, Swat',            'Critical', 'Pending',    NULL),
(3, 4, 'Rescue',  'Two children missing after flash flood in residential area',     'Mingora, KPK',           'Critical', 'InProgress', 4),
(8, 3, 'Medical', 'Fire burns victim needs hospital transfer',                      'SITE Area, Karachi',     'High',     'Resolved',   2);

-- ============================================================
-- Volunteers
-- ============================================================
INSERT INTO Volunteers (UserID, Skills, Availability, TotalTasksDone) VALUES
(6, 'First Aid, Food Distribution, Counseling', 'Available', 12),
(7, 'Driving, Heavy Lifting, Camp Setup',        'Busy',      8),
(10,'Medical Assistance, Translation',            'Available', 5);

-- ============================================================
-- Relief Camps
-- ============================================================
INSERT INTO ReliefCamps (CampName, Location, IncidentID, TotalCapacity, CurrentOccupancy, ManagerID, Status, OpenedDate) VALUES
('Sukkur Relief Camp A',   'Sukkur Sports Ground, Sindh',   1, 500, 423, 1, 'Active', '2024-08-16'),
('Sukkur Relief Camp B',   'Sukkur School Ground, Sindh',   1, 300, 298, 1, 'Active', '2024-08-17'),
('Ziarat Earthquake Camp', 'Ziarat Town Hall, Balochistan', 2, 200, 145, 1, 'Active', '2024-07-23'),
('Swat Flood Camp',        'Mingora Cricket Ground, KPK',   4, 400, 380, 1, 'Active', '2024-08-29');

-- ============================================================
-- Supplies
-- ============================================================
INSERT INTO Supplies (CampID, SupplyType, ItemName, Quantity, Unit) VALUES
(1, 'Food',     'Rice',              500, 'KG'),
(1, 'Food',     'Flour',             300, 'KG'),
(1, 'Water',    'Mineral Water',    2000, 'Liters'),
(1, 'Medicine', 'ORS Packets',      1000, 'Units'),
(1, 'Medicine', 'Paracetamol',       500, 'Units'),
(2, 'Food',     'Canned Food',       200, 'Boxes'),
(2, 'Clothing', 'Blankets',          300, 'Units'),
(3, 'Medicine', 'First Aid Kits',     50, 'Units'),
(3, 'Food',     'Ready Meal Packs',  400, 'Units'),
(4, 'Water',    'Purification Tabs',1500, 'Units');

-- ============================================================
-- Missions
-- ============================================================
INSERT INTO Missions (MissionName, RequestID, TeamID, IncidentID, AssignedBy, Status, StartTime) VALUES
('Rooftop Evacuation - Sukkur',    1, 1, 1, 1, 'Active',     '2024-08-15 14:00'),
('Medical Aid - Khanpur Village',  2, 2, 1, 1, 'Active',     '2024-08-16 09:00'),
('Ziarat Shelter Setup',           3, 5, 2, 1, 'Completed',  '2024-07-23 08:00'),
('Swat Child Search Operation',    5, 4, 4, 1, 'Active',     '2024-08-29 10:00'),
('Karachi Fire Medical Response',  6, 2, 3, 1, 'Completed',  '2024-09-05 16:00');

-- ============================================================
-- Notifications
-- ============================================================
INSERT INTO Notifications (UserID, Title, Message, Type) VALUES
(2, 'Request Assigned',     'Your rescue request has been assigned to Alpha Rescue Unit', 'Success'),
(3, 'Team En Route',        'Bravo Medical Team is on the way to your location',          'Info'),
(1, 'New Emergency Alert',  'Critical flood situation reported in Swat district',          'Alert'),
(4, 'Mission Assigned',     'You have been assigned to Rooftop Evacuation mission',        'Info'),
(1, 'Camp at Full Capacity','Sukkur Relief Camp B is at 99% capacity',                    'Warning');

PRINT 'Sample data inserted successfully!';
GO
