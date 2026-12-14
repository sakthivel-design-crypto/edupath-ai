const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const db = require("../database/db");
const { getPublicRoles, getRoleById } = require("../config/resumeRoles");
const { maxFileBytes, maxFileMegabytes } = require("../config/resumeLimits");
const httpError = require("../middleware/httpError");
const { analyzeResumeText } = require("../services/resumeAnalysisService");
const { extractResumeText, getResumeExtension } = require("../services/resumeDocumentService");
const { addGeminiInsights, isGeminiConfigured } = require("../services/resumeAiService");

const privateResumeDirectory = process.env.RESUME_STORAGE_DIR?.trim()
  ? path.resolve(process.env.RESUME_STORAGE_DIR)
  : path.resolve(__dirname, "..", "..", "data", "private-resumes");

const resumeProjection = `
  SELECT
    id,
    storage_name AS storageName,
    original_name AS fileName,
    extension,
    size_bytes AS sizeBytes,
    target_role_id AS targetRoleId,
    target_role_name AS targetRoleName,
    analysis_mode AS analysisMode,
    analysis_json AS analysisJson,
    created_at AS createdAt
  FROM resume_analyses
`;

const selectAllResumes = db.prepare(`
  ${resumeProjection}
  WHERE owner_uid = ?
  ORDER BY created_at DESC, id DESC
`);
const selectResumeById = db.prepare(
  `${resumeProjection} WHERE id = ? AND owner_uid = ?`,
);
const insertResume = db.prepare(`
  INSERT INTO resume_analyses (
    id,
    owner_uid,
    storage_name,
    original_name,
    extension,
    size_bytes,
    target_role_id,
    target_role_name,
    analysis_mode,
    analysis_json
  ) VALUES (
    @id,
    @ownerUid,
    @storageName,
    @fileName,
    @extension,
    @sizeBytes,
    @targetRoleId,
    @targetRoleName,
    @analysisMode,
    @analysisJson
  )
`);
const deleteResumeStatement = db.prepare(
  "DELETE FROM resume_analyses WHERE id = ? AND owner_uid = ?",
);

function parseResumeId(value) {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  ) {
    throw httpError(400, "Resume ID is invalid.");
  }
  return value;
}

function sanitizeOriginalName(value) {
  const baseName = value.split(/[\\/]/).pop() || "resume";
  const safeName = baseName
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_")
    .trim()
    .slice(0, 180);
  return safeName || "resume";
}

function getStoredFilePath(storageName) {
  if (!/^[0-9a-f-]{36}\.(?:pdf|docx)$/i.test(storageName)) {
    throw httpError(500, "Stored resume file metadata is invalid.");
  }

  const resolvedPath = path.resolve(privateResumeDirectory, storageName);
  if (path.dirname(resolvedPath) !== privateResumeDirectory) {
    throw httpError(500, "Stored resume file path is invalid.");
  }
  return resolvedPath;
}

function serializeResume(row) {
  const { analysisJson, storageName, ...metadata } = row;
  return {
    ...metadata,
    analysis: JSON.parse(analysisJson),
  };
}

async function analyzeResume(req, res) {
  if (!req.file) {
    throw httpError(400, "Select a PDF or DOCX resume to analyze.");
  }

  const body = req.body ?? {};
  const targetRoleId = typeof body.targetRoleId === "string"
    ? body.targetRoleId.trim()
    : "";
  const role = getRoleById(targetRoleId);
  if (!role) {
    throw httpError(400, "Select a configured target job role.");
  }

  const analysisMode = body.analysisMode === undefined
    ? "rules"
    : body.analysisMode;
  if (analysisMode !== "rules" && analysisMode !== "gemini") {
    throw httpError(400, "Analysis mode must be rules or gemini.");
  }
  if (analysisMode === "gemini" && body.consentToGemini !== "true") {
    throw httpError(400, "Explicit consent is required before sending resume text to Gemini.");
  }
  if (analysisMode === "gemini" && !isGeminiConfigured()) {
    throw httpError(503, "Gemini is not configured on this server; choose rule-based analysis.");
  }

  const extension = getResumeExtension(req.file.originalname);
  const extractedText = await extractResumeText(req.file.buffer, extension);
  let analysis = analyzeResumeText(extractedText, targetRoleId);
  if (!analysis) {
    throw httpError(400, "The selected target job role is not configured.");
  }
  if (analysisMode === "gemini") {
    analysis = await addGeminiInsights(extractedText, analysis);
  }

  const id = crypto.randomUUID();
  const storageName = `${id}${extension}`;
  const filePath = getStoredFilePath(storageName);
  const fileName = sanitizeOriginalName(req.file.originalname);
  const sizeBytes = req.file.size;

  await fs.mkdir(privateResumeDirectory, { recursive: true, mode: 0o700 });
  await fs.writeFile(filePath, req.file.buffer, {
    flag: "wx",
    mode: 0o600,
  });

  try {
    insertResume.run({
      id,
      ownerUid: req.user.uid,
      storageName,
      fileName,
      extension,
      sizeBytes,
      targetRoleId: role.id,
      targetRoleName: role.name,
      analysisMode,
      analysisJson: JSON.stringify(analysis),
    });
  } catch (error) {
    try {
      await fs.unlink(filePath);
    } catch (cleanupError) {
      console.error("Private resume cleanup failed after database error.", {
        code: cleanupError.code,
      });
    }
    throw error;
  }

  res.status(201).json({
    resume: serializeResume(selectResumeById.get(id, req.user.uid)),
    upload: {
      fileName,
      sizeBytes,
      extension,
    },
  });
}

function getResumes(req, res) {
  res.json({
    resumes: selectAllResumes.all(req.user.uid).map(serializeResume),
    roles: getPublicRoles(),
    aiAvailable: isGeminiConfigured(),
    maxUploadBytes: maxFileBytes,
    maxUploadMegabytes: maxFileMegabytes,
  });
}

function getResumeById(req, res) {
  const id = parseResumeId(req.params.id);
  const resume = selectResumeById.get(id, req.user.uid);
  if (!resume) {
    throw httpError(404, "Resume analysis not found.");
  }
  res.json({ resume: serializeResume(resume) });
}

async function deleteResume(req, res) {
  const id = parseResumeId(req.params.id);
  const resume = selectResumeById.get(id, req.user.uid);
  if (!resume) {
    throw httpError(404, "Resume analysis not found.");
  }

  const filePath = getStoredFilePath(resume.storageName);
  const quarantineName = `.deleting-${crypto.randomUUID()}`;
  const quarantinePath = path.resolve(privateResumeDirectory, quarantineName);
  let fileMoved = false;

  try {
    await fs.rename(filePath, quarantinePath);
    fileMoved = true;
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw httpError(500, "The private resume file could not be prepared for deletion.");
    }
  }

  try {
    const result = deleteResumeStatement.run(id, req.user.uid);
    if (result.changes !== 1) {
      throw httpError(404, "Resume analysis not found.");
    }
  } catch (error) {
    if (fileMoved) {
      try {
        await fs.rename(quarantinePath, filePath);
      } catch (restoreError) {
        console.error("Private resume restore failed after database error.", {
          code: restoreError.code,
        });
      }
    }
    throw error;
  }

  if (fileMoved) {
    try {
      await fs.unlink(quarantinePath);
    } catch (error) {
      console.error("Private resume cleanup failed after analysis deletion.", {
        id,
        code: error.code,
      });
      throw httpError(
        500,
        "Analysis metadata was deleted, but private file cleanup needs administrator attention.",
      );
    }
  }

  res.json({ deleted: true, id });
}

module.exports = {
  analyzeResume,
  deleteResume,
  getResumeById,
  getResumes,
};
