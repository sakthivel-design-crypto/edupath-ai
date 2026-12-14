const multer = require("multer");
const httpError = require("./httpError");
const { maxFileBytes } = require("../config/resumeLimits");

const mimeTypes = {
  ".pdf": new Set(["application/pdf", "application/octet-stream"]),
  ".docx": new Set([
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/octet-stream",
  ]),
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maxFileBytes,
    files: 1,
    fields: 3,
    parts: 4,
    fieldNameSize: 64,
    fieldSize: 256,
  },
  fileFilter(req, file, callback) {
    const extension = file.originalname
      .toLowerCase()
      .slice(file.originalname.lastIndexOf("."));
    if (!mimeTypes[extension]) {
      callback(httpError(400, "Upload a PDF or DOCX resume."));
      return;
    }
    if (!mimeTypes[extension].has(file.mimetype)) {
      callback(httpError(400, "The file type does not match the selected resume format."));
      return;
    }
    callback(null, true);
  },
});

function handleResumeUpload(req, res, next) {
  upload.single("resume")(req, res, (error) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      const message = error.code === "LIMIT_FILE_SIZE"
        ? `Resume file exceeds the ${Math.floor(maxFileBytes / (1024 * 1024))} MB limit.`
        : "Resume upload contains unsupported or excessive form data.";
      next(httpError(status, message));
      return;
    }

    next(error);
  });
}

module.exports = { handleResumeUpload };
