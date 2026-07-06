# Project Structure & Code Organization

## Folder Structure

```
project/
├── config.js                    # Application configuration
├── constants.js                 # Application constants
├── db.js                       # Database connection manager
├── server.js                   # Main application entry point
├── package.json                # Project dependencies
├── .env.example                # Environment variables template
├── .env                        # Environment variables (not in git)
├── README.md                   # Project documentation
│
├── middleware/
│   └── auth.js                # Authentication & authorization middleware
│
├── routes/
│   ├── auth.js                # Authentication endpoints
│   └── api.js                 # Main API endpoints
│
├── utils/
│   ├── logger.js              # Logging utility
│   └── validators.js          # Validation functions
│
├── frontend/
│   ├── login.html             # Login page
│   ├── dashboard.html         # Main dashboard
│   └── register.html          # Registration page
│
├── sql/
│   ├── 01_schema.sql          # Database schema
│   ├── 02_sample_data.sql     # Sample data
│   └── 03_procedures_triggers_views.sql
│
└── logs/                       # Application logs (auto-generated)
    ├── error.log
    ├── warn.log
    ├── info.log
    └── debug.log
```

## Module Descriptions

### Core Files
- **config.js**: Centralized configuration management, environment variables
- **constants.js**: Application-wide constants and enum values
- **db.js**: Database connection pool and query execution
- **server.js**: Express app initialization and route setup

### Middleware (`middleware/`)
- **auth.js**: Authentication, authorization, and error handling middleware

### Routes (`routes/`)
- **auth.js**: POST `/api/auth/login` and `/api/auth/register`
- **api.js**: API endpoints for disasters, requests, and statistics

### Utilities (`utils/`)
- **logger.js**: Centralized logging with file persistence
- **validators.js**: Input validation and sanitization functions

### Frontend (`frontend/`)
- HTML files for login, registration, and dashboard UI

### Database (`sql/`)
- SQL scripts for schema, sample data, and database objects

## Usage Examples

### Import Configuration
```javascript
const config = require('./config');
console.log(config.port); // 3001
console.log(config.roles.ADMIN); // 'Admin'
```

### Use Database Module
```javascript
const db = require('./db');

// Execute query
const result = await db.executeQuery('SELECT * FROM "Users"');

// Check connection
if (db.isConnected()) {
  // Database available
}
```

### Use Logger
```javascript
const logger = require('./utils/logger');

logger.info('Application started');
logger.error('Database connection failed');
logger.warn('High memory usage');
```

### Use Validators
```javascript
const { validateEmail, validateRequired } = require('./utils/validators');

const emailValidation = validateEmail('user@example.com');
if (!emailValidation.valid) {
  console.error(emailValidation.message);
}
```

## Environment Setup

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```

2. Update `.env` with your database connection:
   ```
   DATABASE_URL=postgresql://user:password@host:port/database
   PORT=3001
   ```

## API Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/register` - User registration

### Disasters
- `GET /api/disasters` - Fetch all disasters
- `POST /api/disasters` - Create new disaster

### Requests
- `GET /api/requests` - Fetch all requests
- `POST /api/requests` - Create new request

### Statistics
- `GET /api/dashboard-stats` - Dashboard statistics
- `GET /api/db-status` - Database connection status

## Error Handling

The application includes comprehensive error handling:
- Database constraint violations (duplicate, foreign key)
- Input validation errors
- Authentication/authorization errors
- Database connection errors
- All errors logged to `logs/` directory

## Testing & Development

```bash
# Install dependencies
npm install

# Start development server
npm start

# Server runs on http://localhost:3001 (or next available port)
```

## Best Practices Implemented

✅ **Separation of Concerns**: Database, routes, middleware separated  
✅ **Configuration Management**: Centralized config from environment variables  
✅ **Error Handling**: Comprehensive error handling middleware  
✅ **Logging**: Request/response logging with file persistence  
✅ **Validation**: Input validation and sanitization  
✅ **Constants**: Centralized constants to avoid magic strings  
✅ **Documentation**: JSDoc comments on all functions  
✅ **Pool Management**: Database connection pooling for performance  

