module.exports = function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  let status = Number.isInteger(error.status)
    ? error.status
    : Number.isInteger(error.statusCode)
      ? error.statusCode
      : 500;
  let message = error.message || "Internal Server Error";

  if (error.type === "entity.parse.failed") {
    status = 400;
    message = "Malformed JSON request body.";
  } else if (error.type === "entity.too.large") {
    status = 413;
    message = "Request body is too large.";
  }

  if (status < 400 || status > 599) {
    status = 500;
  }

  if (status >= 500) {
    console.error(error);
    message = "Internal Server Error";
  }

  const response = { error: message };

  if (status < 500 && Array.isArray(error.details)) {
    response.details = error.details;
  }

  res.status(status).json(response);
};
