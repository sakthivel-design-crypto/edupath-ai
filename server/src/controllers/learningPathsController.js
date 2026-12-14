const { careerOptions, getCareerById } = require("../config/careerCatalog");
const httpError = require("../middleware/httpError");
const {
  deleteLearningPath,
  generateLearningPath,
  getLearningPath,
  listLearningPaths,
  updateLearningPathProgress,
} = require("../services/learningPathService");

const allowedProfileTypes = new Set(["student", "manual"]);
const allowedSkills = new Map(
  careerOptions.skills.map((skill) => [skill.toLocaleLowerCase(), skill]),
);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateGenerateRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Learning path validation failed.", [
      { field: "form", message: "A JSON object is required." },
    ]);
  }

  const errors = [];
  const profileType = body.profileType;
  if (!allowedProfileTypes.has(profileType)) {
    errors.push({ field: "profileType", message: "Choose an existing student or manual demo profile." });
  }

  const careerId = typeof body.careerId === "string" ? body.careerId.trim() : "";
  if (!careerId) {
    errors.push({ field: "careerId", message: "Target career is required." });
  }

  const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
  if (profileType === "student" && (!studentId || studentId.length > 50)) {
    errors.push({ field: "studentId", message: "Select a valid existing Student ID." });
  }
  if (profileType === "manual" && body.studentId !== undefined) {
    errors.push({ field: "studentId", message: "Manual demo profiles cannot be linked to a student record." });
  }

  const rawProfile = body.profile === undefined ? {} : body.profile;
  if (!rawProfile || typeof rawProfile !== "object" || Array.isArray(rawProfile)) {
    errors.push({ field: "profile", message: "Profile must be an object." });
  }
  const skills = [];
  const rawSkills = rawProfile && typeof rawProfile === "object" && !Array.isArray(rawProfile)
    ? rawProfile.skills
    : undefined;
  if (rawSkills !== undefined && (!Array.isArray(rawSkills) || rawSkills.length > 20)) {
    errors.push({ field: "profile.skills", message: "Choose at most 20 configured skills." });
  } else if (Array.isArray(rawSkills)) {
    for (const skill of rawSkills) {
      if (typeof skill !== "string" || !allowedSkills.has(skill.trim().toLocaleLowerCase())) {
        errors.push({ field: "profile.skills", message: "Skills must come from the configured career skill list." });
        continue;
      }
      const canonical = allowedSkills.get(skill.trim().toLocaleLowerCase());
      if (!skills.includes(canonical)) skills.push(canonical);
    }
  }
  if (profileType === "student" && skills.length > 0) {
    errors.push({ field: "profile.skills", message: "Self-reported skills are only accepted for manual demo profiles; use an explicitly selected resume for student evidence." });
  }

  const resumeAnalysisId = body.resumeAnalysisId === undefined || body.resumeAnalysisId === ""
    ? ""
    : typeof body.resumeAnalysisId === "string"
      ? body.resumeAnalysisId.trim()
      : "";
  if (body.resumeAnalysisId !== undefined && body.resumeAnalysisId !== "" && !uuidPattern.test(resumeAnalysisId)) {
    errors.push({ field: "resumeAnalysisId", message: "Resume analysis ID is invalid." });
  }

  if (errors.length > 0) {
    throw httpError(400, "Learning path validation failed.", errors);
  }
  if (!getCareerById(careerId)) {
    throw httpError(404, "Career not found in the configured career catalog.");
  }

  return {
    profileType,
    studentId: profileType === "student" ? studentId : "",
    career: getCareerById(careerId),
    profile: { skills },
    resumeAnalysisId,
  };
}

function parsePathId(value) {
  if (typeof value !== "string" || !uuidPattern.test(value)) {
    throw httpError(400, "Learning path ID is invalid.");
  }
  return value;
}

function generate(req, res) {
  const input = validateGenerateRequest(req.body);
  const learningPath = generateLearningPath({ ...input, ownerUid: req.user.uid });
  res.status(201).json({ learningPath });
}

function list(req, res) {
  res.json({ learningPaths: listLearningPaths(req.user.uid) });
}

function getById(req, res) {
  const id = parsePathId(req.params.id);
  const learningPath = getLearningPath(id, req.user.uid);
  if (!learningPath) throw httpError(404, "Learning path not found.");
  res.json({ learningPath });
}

function updateProgress(req, res) {
  const id = parsePathId(req.params.id);
  const updates = req.body?.updates;
  if (!Array.isArray(updates) || updates.length < 1 || updates.length > 200) {
    throw httpError(400, "Provide between 1 and 200 task progress updates.");
  }
  const learningPath = updateLearningPathProgress(id, updates, req.user.uid);
  if (!learningPath) throw httpError(404, "Learning path not found.");
  res.json({ learningPath });
}

function remove(req, res) {
  const id = parsePathId(req.params.id);
  if (!deleteLearningPath(id, req.user.uid)) {
    throw httpError(404, "Learning path not found.");
  }
  res.json({ deleted: true, id });
}

module.exports = {
  generate,
  getById,
  list,
  remove,
  updateProgress,
  validateGenerateRequest,
};
