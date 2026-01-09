const winston = require('winston');
const path = require('path');

/**
 * Winston Logger Configuration
 *
 * Supports three modes based on NODE_ENV:
 * - development: Console output only
 * - testing: Console + rotating file logs
 * - production: Rotating file logs only
 *
 * Required environment variables:
 * - NODE_ENV: development, testing, or production
 * - NAME_APP: Application identifier (used for log file naming)
 * - PATH_TO_LOGS: Absolute path to log directory
 *
 * Optional environment variables:
 * - LOG_MAX_SIZE: Max size per log file in MB (default: 5)
 * - LOG_MAX_FILES: Number of rotated files to keep (default: 5)
 *
 * Child process support:
 * - If NAME_CHILD_PROCESS_SEMANTIC_SCORER exists and NAME_APP doesn't,
 *   the child process will use NAME_CHILD_PROCESS_SEMANTIC_SCORER as NAME_APP
 */

// ============================================================================
// Environment Variable Validation
// ============================================================================

const requiredVars = ['NODE_ENV', 'PATH_TO_LOGS'];
const missingVars = [];

// Check standard required variables
for (const varName of requiredVars) {
  if (!process.env[varName]) {
    missingVars.push(varName);
  }
}

// Handle NAME_APP logic for parent and child processes
// Parent process: NAME_APP must exist
// Child process: Can use NAME_CHILD_PROCESS_SEMANTIC_SCORER if NAME_APP doesn't exist
let nameApp = process.env.NAME_APP;

if (!nameApp) {
  // Check if this is a child process that should use the child process name
  if (process.env.NAME_CHILD_PROCESS_SEMANTIC_SCORER) {
    nameApp = process.env.NAME_CHILD_PROCESS_SEMANTIC_SCORER;
    // Set NAME_APP for consistency throughout the application
    process.env.NAME_APP = nameApp;
  } else {
    missingVars.push('NAME_APP');
  }
}

// If any required variables are missing, exit with fatal error
if (missingVars.length > 0) {
  const errorMessage = `
================================================================================
FATAL ERROR: Missing required environment variables for logger initialization
================================================================================

Missing variables:
${missingVars.map(v => `  - ${v}`).join('\n')}

Please ensure these variables are set in your .env file:
  - NODE_ENV: Set to 'development', 'testing', or 'production'
  - NAME_APP: Application identifier (e.g., 'NewsNexusRequesterNewsDataIo01')
  - PATH_TO_LOGS: Absolute path to log directory

For child processes:
  - Either set NAME_APP, or set NAME_CHILD_PROCESS_SEMANTIC_SCORER

Exiting application...
================================================================================
`;

  console.error(errorMessage);
  process.exit(1);
}

// ============================================================================
// Configuration
// ============================================================================

const NODE_ENV = process.env.NODE_ENV;
const PATH_TO_LOGS = process.env.PATH_TO_LOGS;
const NAME_APP = nameApp;

// Optional configuration with defaults
const LOG_MAX_SIZE_MB = process.env.LOG_MAX_SIZE || 5;
const LOG_MAX_SIZE_BYTES = LOG_MAX_SIZE_MB * 1024 * 1024; // Convert MB to bytes
const LOG_MAX_FILES = process.env.LOG_MAX_FILES || 5;

// Validate NODE_ENV
const validEnvironments = ['development', 'testing', 'production'];
if (!validEnvironments.includes(NODE_ENV)) {
  console.error(`
================================================================================
FATAL ERROR: Invalid NODE_ENV value
================================================================================

Current value: ${NODE_ENV}
Valid values: ${validEnvironments.join(', ')}

Please update your .env file with a valid NODE_ENV value.
Exiting application...
================================================================================
`);
  process.exit(1);
}

// ============================================================================
// Log Level Configuration
// ============================================================================

const getLogLevel = () => {
  switch (NODE_ENV) {
    case 'development':
      return 'debug'; // All levels
    case 'testing':
    case 'production':
      return 'info'; // info and above (error, warn, info, http)
    default:
      return 'info';
  }
};

// ============================================================================
// Winston Format Configuration
// ============================================================================

const logFormat = winston.format.combine(
  winston.format.timestamp({
    format: 'YYYY-MM-DD HH:mm:ss'
  }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.printf(({ level, message, timestamp, stack }) => {
    const baseMessage = `${timestamp} [${level.toUpperCase()}]: ${message}`;
    return stack ? `${baseMessage}\n${stack}` : baseMessage;
  })
);

// ============================================================================
// Transport Configuration
// ============================================================================

const transports = [];

// Console transport (development and testing modes)
if (NODE_ENV === 'development' || NODE_ENV === 'testing') {
  transports.push(
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        logFormat
      )
    })
  );
}

// File transports (testing and production modes)
if (NODE_ENV === 'testing' || NODE_ENV === 'production') {
  const logFilePath = path.join(PATH_TO_LOGS, `${NAME_APP}.log`);

  transports.push(
    new winston.transports.File({
      filename: logFilePath,
      maxsize: LOG_MAX_SIZE_BYTES,
      maxFiles: LOG_MAX_FILES,
      format: logFormat,
      tailable: true // Numbered files are in descending order (newest = 1)
    })
  );
}

// ============================================================================
// Logger Instance
// ============================================================================

const logger = winston.createLogger({
  level: getLogLevel(),
  format: logFormat,
  transports: transports,
  exitOnError: false
});

// ============================================================================
// Startup Information
// ============================================================================

logger.info('================================================================================');
logger.info(`Logger initialized for: ${NAME_APP}`);
logger.info(`Environment: ${NODE_ENV}`);
logger.info(`Log level: ${getLogLevel()}`);
logger.info(`Log output: ${
  NODE_ENV === 'development' ? 'Console only' :
  NODE_ENV === 'testing' ? 'Console + Files' :
  'Files only'
}`);

if (NODE_ENV === 'testing' || NODE_ENV === 'production') {
  logger.info(`Log directory: ${PATH_TO_LOGS}`);
  logger.info(`Log file name: ${NAME_APP}.log`);
  logger.info(`Max file size: ${LOG_MAX_SIZE_MB}MB`);
  logger.info(`Max files: ${LOG_MAX_FILES}`);
}

logger.info('================================================================================');

// ============================================================================
// Export
// ============================================================================

module.exports = logger;
