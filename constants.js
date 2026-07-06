/**
 * Application Constants
 * Centralized constants used throughout the application
 */

const DISASTER_STATUS = {
  ACTIVE: 'Active',
  RESOLVED: 'Resolved',
  ARCHIVED: 'Archived'
};

const REQUEST_STATUS = {
  PENDING: 'Pending',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'InProgress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled'
};

const REQUEST_TYPES = {
  RESCUE: 'Rescue',
  MEDICAL: 'Medical',
  FOOD: 'Food',
  SHELTER: 'Shelter',
  WATER: 'Water'
};

const PRIORITY_LEVELS = {
  CRITICAL: 'Critical',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low'
};

const TEAM_STATUS = {
  AVAILABLE: 'Available',
  DEPLOYED: 'Deployed',
  RESTING: 'Resting',
  OFF_DUTY: 'OffDuty'
};

const MISSION_STATUS = {
  PENDING: 'Pending',
  IN_PROGRESS: 'InProgress',
  COMPLETED: 'Completed',
  FAILED: 'Failed'
};

const ERROR_MESSAGES = {
  UNAUTHORIZED: 'You are not authorized to perform this action',
  DATABASE_ERROR: 'Database operation failed',
  INVALID_INPUT: 'Invalid input provided',
  RECORD_NOT_FOUND: 'Record not found',
  DUPLICATE_ENTRY: 'This record already exists',
  SERVER_ERROR: 'An unexpected error occurred'
};

const SUCCESS_MESSAGES = {
  OPERATION_SUCCESS: 'Operation completed successfully',
  RECORD_CREATED: 'Record created successfully',
  RECORD_UPDATED: 'Record updated successfully',
  RECORD_DELETED: 'Record deleted successfully'
};

module.exports = {
  DISASTER_STATUS,
  REQUEST_STATUS,
  REQUEST_TYPES,
  PRIORITY_LEVELS,
  TEAM_STATUS,
  MISSION_STATUS,
  ERROR_MESSAGES,
  SUCCESS_MESSAGES
};
