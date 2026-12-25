/** Allowed values shared by validation and routes. Kept in step with the CHECK constraints in db/migrations. */
module.exports = {
  ROLES: ['Admin', 'Citizen', 'Rescue Team', 'Volunteer'],
  SELF_REGISTER_ROLES: ['Citizen', 'Volunteer', 'Rescue Team'],
  ROLE_PREFIX: { Admin: 'ADM', Citizen: 'CTZ', Volunteer: 'VOL', 'Rescue Team': 'RSC' },
  DISASTER_TYPES: ['Flood', 'Earthquake', 'Fire', 'Cyclone', 'Landslide', 'Drought', 'Industrial Accident', 'Other'],
  DISASTER_STATUS: ['Active', 'Contained', 'Resolved'],
  LEVELS: ['Low', 'Medium', 'High', 'Critical'],
  REQUEST_TYPES: ['Rescue', 'Medical', 'Food', 'Shelter', 'Water'],
  TEAM_STATUS_EDITABLE: ['Available', 'Off-Duty'],
  CAMP_STATUS: ['Active', 'Closed'],
  AVAILABILITY: ['Available', 'Busy', 'Off-Duty'],
  SUPPLY_CATEGORIES: ['Food', 'Water', 'Medicine', 'Clothing', 'Other']
};
