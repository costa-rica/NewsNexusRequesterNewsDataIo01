/**
 * Winston Logger Configuration - V03
 *
 * Implements the logging requirements from docs/LOGGING_NODE_JS_V03.md
 *
 * Features:
 * - Three-tier NODE_ENV system (development, testing, production)
 * - Monkey-patches console.* methods for zero code changes
 * - Separate log files for parent and child processes
 * - Environment-specific logging behavior
 */

const winston = require("winston");
const path = require("path");
const fs = require("fs");

// Detect if running as child process
const isChildProcess = process.send !== undefined;

// Determine environment
const nodeEnv = process.env.NODE_ENV || "development";
const isProduction = nodeEnv === "production";
const isTesting = nodeEnv === "testing";
const isDevelopment = nodeEnv === "development";

// Get process name and validate
let processName;
let processId;

if (isChildProcess) {
  // Child process: Must have NAME_CHILD_PROCESS_SEMANTIC_SCORER
  processName = process.env.NAME_CHILD_PROCESS_SEMANTIC_SCORER;

  if (!processName) {
    logger.error(
      "FATAL ERROR: Child process requires NAME_CHILD_PROCESS_SEMANTIC_SCORER environment variable.\n" +
        "Please add the variable to the parent process .env file.\n" +
        "Example: NAME_CHILD_PROCESS_SEMANTIC_SCORER=NewsNexusSemanticScorer02"
    );
    process.exit(1);
  }

  processId = `${processName}:${process.pid}`;
} else {
  // Parent process: Use NAME_APP
  processName = process.env.NAME_APP || "app";
  processId = processName;
}

// Log configuration
const logDir = process.env.PATH_TO_LOGS || "./logs";
const maxSize = parseInt(process.env.LOG_MAX_SIZE) || 10485760; // 10MB default
const maxFiles = parseInt(process.env.LOG_MAX_FILES) || 10;

// Determine log level based on environment
let logLevel;
if (isProduction) {
  logLevel = "error"; // Only errors in production
} else if (isTesting) {
  logLevel = "info"; // Info and above in testing
} else {
  logLevel = "debug"; // All levels in development
}

// Create log directory if it doesn't exist (for testing/production)
if ((isProduction || isTesting) && !fs.existsSync(logDir)) {
  try {
    fs.mkdirSync(logDir, { recursive: true });
    logger.info(`[Logger] Created log directory: ${logDir}`);
  } catch (error) {
    logger.warn(
      `[Logger] Failed to create log directory: ${logDir}`,
      error.message
    );
    logger.warn("[Logger] Falling back to console logging only");
  }
}

// Define log format for files (production/testing)
const fileFormat = winston.format.combine(
  winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss.SSS" }),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const metaStr = Object.keys(meta).length ? " " + JSON.stringify(meta) : "";
    return `[${timestamp}] [${level.toUpperCase()}] [${processId}] ${message}${metaStr}`;
  })
);

// Define log format for console (development)
const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: "HH:mm:ss" }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const metaStr = Object.keys(meta).length ? " " + JSON.stringify(meta) : "";
    return `${timestamp} ${level} [${processId}] ${message}${metaStr}`;
  })
);

// Create logger
const logger = winston.createLogger({
  level: logLevel,
  transports: [],
});

// Add transports based on environment
if (isProduction || isTesting) {
  // Production and Testing: Write to files
  try {
    logger.add(
      new winston.transports.File({
        filename: path.join(logDir, `${processName}.log`),
        maxsize: maxSize,
        maxFiles: maxFiles,
        tailable: true,
        format: fileFormat,
      })
    );

    // Log initialization message
    logger.info(`Logger initialized in ${nodeEnv} mode`, {
      processName,
      processId,
      logLevel,
      logDir,
      maxSize,
      maxFiles,
      isChildProcess,
    });
  } catch (error) {
    logger.error(
      "[Logger] Failed to initialize file transport:",
      error.message
    );
    logger.warn("[Logger] Falling back to console logging only");

    // Fall back to console if file transport fails
    logger.add(
      new winston.transports.Console({
        format: consoleFormat,
      })
    );
  }
} else {
  // Development: Console only
  logger.add(
    new winston.transports.Console({
      format: consoleFormat,
    })
  );

  logger.debug(`Logger initialized in ${nodeEnv} mode`, {
    processName,
    processId,
    logLevel,
    isChildProcess,
  });
}

// Monkey-patch console methods to use Winston
// This allows existing code to work without changes
const originalConsole = {
  log: logger.info,
  error: logger.error,
  warn: logger.warn,
  info: logger.info,
  debug: logger.debug,
};

logger.info = (...args) => logger.info(args.join(" "));
logger.error = (...args) => logger.error(args.join(" "));
logger.warn = (...args) => logger.warn(args.join(" "));
logger.info = (...args) => logger.info(args.join(" "));
logger.debug = (...args) => logger.debug(args.join(" "));

// Store original console methods on logger for direct access if needed
logger.originalConsole = originalConsole;

// Handle uncaught exceptions and unhandled rejections
if (isProduction || isTesting) {
  process.on("uncaughtException", (error) => {
    logger.error("Uncaught Exception", {
      error: error.message,
      stack: error.stack,
    });
    // Allow process to exit
    process.exit(1);
  });

  process.on("unhandledRejection", (reason, promise) => {
    logger.error("Unhandled Promise Rejection", {
      reason: reason instanceof Error ? reason.message : reason,
      stack: reason instanceof Error ? reason.stack : undefined,
    });
  });
}

module.exports = logger;
