const logger = require("./logger");
const ExcelJS = require("exceljs");
const fs = require("fs");
const path = require("path");

/**
 * Helper function to parse Excel date values
 * Handles both Date objects (from exceljs) and serial numbers (legacy xlsx)
 */
function parseExcelDate(value) {
  if (!value) {
    return "";
  }

  try {
    if (value instanceof Date) {
      // ExcelJS returns Date objects for date cells
      if (!isNaN(value.getTime())) {
        return value.toISOString().split("T")[0];
      }
    } else if (typeof value === "number") {
      // Excel serial number (backward compatibility with xlsx)
      const date = new Date((value - 25569) * 86400 * 1000);
      if (!isNaN(date.getTime())) {
        return date.toISOString().split("T")[0];
      }
    } else if (typeof value === "string") {
      // String date (ISO format or other)
      const date = new Date(value);
      if (!isNaN(date.getTime())) {
        return date.toISOString().split("T")[0];
      }
    }
  } catch (error) {
    logger.error("Error parsing date:", error);
  }

  return "";
}

async function getRequestsParameterArrayFromExcelFile() {
  // Read the workbook
  const workbook = new ExcelJS.Workbook();

  try {
    await workbook.xlsx.readFile(
      process.env.PATH_AND_FILENAME_FOR_QUERY_SPREADSHEET_AUTOMATED
    );
  } catch (error) {
    logger.error(error);
    return [];
  }

  const worksheet = workbook.worksheets[0];

  // Convert to JSON manually
  const jsonData = [];
  const headers = {};

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) {
      // First row contains headers
      row.eachCell((cell, colNumber) => {
        headers[colNumber] = cell.value;
      });
    } else {
      // Data rows
      const rowData = {};
      row.eachCell((cell, colNumber) => {
        const header = headers[colNumber];
        if (header) {
          rowData[header] = cell.value;
        }
      });
      jsonData.push(rowData);
    }
  });

  // Map to array of clean query objects
  const queryObjects = jsonData.map((row) => {
    const parsedDate = parseExcelDate(row.startDate);

    return {
      id: row.id,
      andString: row.andString || "",
      orString: row.orString || "",
      notString: row.notString || "",
      dateStartOfRequest: parsedDate || "",
      includeDomainsArrayString: row.includeDomains || "",
      excludeDomainsArrayString: row.excludeDomains || "",
    };
  });

  return queryObjects;
}

function writeResponseDataFromNewsAggregator(
  NewsArticleAggregatorSourceId,
  newsApiRequest,
  requestResponseData,
  prefix = false
) {
  // logger.info(
  //   "-----> Error and writing into writeResponseDataFromNewsAggregator"
  // );
  const formattedDate = new Date()
    .toISOString()
    .split("T")[0]
    .replace(/-/g, ""); // YYYYMMDD

  const responseDir = process.env.PATH_TO_API_RESPONSE_JSON_FILES;
  const datedDir = path.join(responseDir, formattedDate);

  // ✅ Ensure dated subdirectory exists
  if (!fs.existsSync(datedDir)) {
    fs.mkdirSync(datedDir, { recursive: true });
  } else {
    logger.info("-----> datedDir already exists");
  }
  // logger.info(
  //   "-----> newsApiRequest ",
  //   JSON.stringify(newsApiRequest, null, 2)
  // );

  // ✅ Remove date from filename
  const responseFilename = prefix
    ? `failed_requestId${newsApiRequest.id}_apiId${NewsArticleAggregatorSourceId}.json`
    : `requestId${newsApiRequest.id}_apiId${NewsArticleAggregatorSourceId}.json`;

  const responseFilePath = path.join(datedDir, responseFilename);

  let jsonToStore = requestResponseData;
  if (newsApiRequest.url) {
    jsonToStore.requestUrl = newsApiRequest.url;
  }

  fs.writeFileSync(
    responseFilePath,
    JSON.stringify(jsonToStore, null, 2),
    "utf-8"
  );
}

module.exports = {
  getRequestsParameterArrayFromExcelFile,
  writeResponseDataFromNewsAggregator,
};
