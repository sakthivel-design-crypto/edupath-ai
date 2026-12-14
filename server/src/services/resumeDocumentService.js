const mammoth = require("mammoth");
const { PDFParse } = require("pdf-parse");
const httpError = require("../middleware/httpError");

const maxExtractedCharacters = 200_000;
const maxDocxExpandedBytes = 20 * 1024 * 1024;
const maxDocxEntries = 1_000;

function getResumeExtension(originalName) {
  const extension = originalName.toLowerCase().slice(originalName.lastIndexOf("."));
  if (extension !== ".pdf" && extension !== ".docx") {
    throw httpError(400, "Upload a PDF or DOCX resume.");
  }
  return extension;
}

function validateFileSignature(buffer, extension) {
  if (extension === ".pdf") {
    if (buffer.length < 5 || buffer.toString("ascii", 0, 5) !== "%PDF-") {
      throw httpError(400, "The uploaded file is not a valid PDF document.");
    }
    return;
  }

  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw httpError(400, "The uploaded file is not a valid DOCX document.");
  }
}

function inspectDocxZip(buffer) {
  const minimumEndRecordSize = 22;
  const searchStart = Math.max(0, buffer.length - 65_557);
  let endOffset = -1;

  for (let offset = buffer.length - minimumEndRecordSize; offset >= searchStart; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      endOffset = offset;
      break;
    }
  }

  if (endOffset < 0 || endOffset + minimumEndRecordSize > buffer.length) {
    throw httpError(422, "The DOCX document is corrupted or unreadable.");
  }

  const diskNumber = buffer.readUInt16LE(endOffset + 4);
  const centralDirectoryDisk = buffer.readUInt16LE(endOffset + 6);
  const diskEntryCount = buffer.readUInt16LE(endOffset + 8);
  const entryCount = buffer.readUInt16LE(endOffset + 10);
  const centralDirectorySize = buffer.readUInt32LE(endOffset + 12);
  const centralDirectoryOffset = buffer.readUInt32LE(endOffset + 16);
  const commentLength = buffer.readUInt16LE(endOffset + 20);

  if (
    diskNumber !== 0 ||
    centralDirectoryDisk !== 0 ||
    diskEntryCount !== entryCount ||
    entryCount === 0 ||
    entryCount > maxDocxEntries ||
    centralDirectoryOffset + centralDirectorySize > endOffset ||
    endOffset + minimumEndRecordSize + commentLength > buffer.length
  ) {
    throw httpError(422, "The DOCX document is corrupted or unreadable.");
  }

  let cursor = centralDirectoryOffset;
  let expandedBytes = 0;
  let hasContentTypes = false;
  let hasDocumentXml = false;

  for (let index = 0; index < entryCount; index += 1) {
    if (
      cursor + 46 > endOffset ||
      buffer.readUInt32LE(cursor) !== 0x02014b50
    ) {
      throw httpError(422, "The DOCX document is corrupted or unreadable.");
    }

    const flags = buffer.readUInt16LE(cursor + 8);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const expandedSize = buffer.readUInt32LE(cursor + 24);
    const filenameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const entryCommentLength = buffer.readUInt16LE(cursor + 32);
    const entryEnd =
      cursor + 46 + filenameLength + extraLength + entryCommentLength;

    if (
      entryEnd > endOffset ||
      (flags & 0x0001) !== 0 ||
      compressedSize === 0xffffffff ||
      expandedSize === 0xffffffff ||
      expandedSize > maxDocxExpandedBytes
    ) {
      throw httpError(422, "The DOCX document is corrupted or exceeds safe extraction limits.");
    }

    const filename = buffer.toString(
      "utf8",
      cursor + 46,
      cursor + 46 + filenameLength,
    );
    if (
      filename.startsWith("/") ||
      filename.includes("\\") ||
      filename.split("/").includes("..")
    ) {
      throw httpError(422, "The DOCX document contains an unsafe archive path.");
    }

    if (
      expandedSize > 0 &&
      (compressedSize === 0 || expandedSize / compressedSize > 1_000)
    ) {
      throw httpError(422, "The DOCX document exceeds safe extraction limits.");
    }

    expandedBytes += expandedSize;
    if (expandedBytes > maxDocxExpandedBytes) {
      throw httpError(422, "The DOCX document exceeds safe extraction limits.");
    }
    if (filename === "[Content_Types].xml") hasContentTypes = true;
    if (filename === "word/document.xml") hasDocumentXml = true;
    cursor = entryEnd;
  }

  if (!hasContentTypes || !hasDocumentXml) {
    throw httpError(422, "The DOCX document is missing required document content.");
  }
}

function normalizeExtractedText(text) {
  const normalized = text
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f]/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (normalized.length < 20) {
    throw httpError(
      422,
      "No readable resume text was found. The document may be empty or image-only.",
    );
  }
  if (normalized.length > maxExtractedCharacters) {
    throw httpError(413, "The extracted resume text exceeds the safe analysis limit.");
  }

  return normalized;
}

async function extractPdfText(buffer) {
  let parser;
  let result;
  try {
    parser = new PDFParse({ data: buffer });
    result = await parser.getText();
  } catch {
    throw httpError(
      422,
      "The PDF could not be read. It may be corrupted, encrypted, or image-only.",
    );
  } finally {
    if (parser) {
      try {
        await parser.destroy();
      } catch {
        throw httpError(422, "The PDF could not be safely processed.");
      }
    }
  }
  return result.text;
}

async function extractDocxText(buffer) {
  inspectDocxZip(buffer);
  try {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  } catch {
    throw httpError(422, "The DOCX could not be read. It may be corrupted or empty.");
  }
}

async function extractResumeText(buffer, extension) {
  validateFileSignature(buffer, extension);
  const rawText = extension === ".pdf"
    ? await extractPdfText(buffer)
    : await extractDocxText(buffer);
  return normalizeExtractedText(rawText);
}

module.exports = {
  extractResumeText,
  getResumeExtension,
  maxExtractedCharacters,
};
