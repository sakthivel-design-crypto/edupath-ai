function readMaximumFileBytes() {
  const raw = process.env.RESUME_MAX_FILE_MB;
  const value = raw === undefined ? 5 : Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 20) {
    throw new Error("RESUME_MAX_FILE_MB must be a whole number from 1 to 20.");
  }
  return value * 1024 * 1024;
}

const maxFileBytes = readMaximumFileBytes();

module.exports = {
  maxFileBytes,
  maxFileMegabytes: maxFileBytes / (1024 * 1024),
};
