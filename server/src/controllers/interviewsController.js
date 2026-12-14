const {
  careerOptions,
  getCareerById,
} = require("../config/careerCatalog");
const httpError = require("../middleware/httpError");
const { generateGeminiQuestions } = require("../services/interviewAiService");
const { buildRuleQuestions } = require("../services/interviewQuestionService");
const {
  completeInterviewSession,
  createInterviewSession,
  deleteInterview,
  getInterviewHistory,
  getInterviewSession,
  getProfileContext,
  submitInterviewAnswer,
} = require("../services/interviewService");
const { isGeminiConfigured } = require("../services/geminiService");

const profileTypes = new Set(["student", "manual"]);
const difficulties = new Set(["Beginner", "Intermediate", "Advanced"]);
const interviewTypes = new Set(["Technical", "HR", "Mixed"]);
const generationModes = new Set(["rules", "gemini"]);
const allowedSkills = new Map(
  careerOptions.skills.map((skill) => [skill.toLocaleLowerCase(), skill]),
);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateGenerationRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Interview generation validation failed.", [
      { field: "form", message: "A JSON object is required." },
    ]);
  }

  const errors = [];
  const profileType = body.profileType;
  const careerId = typeof body.careerId === "string" ? body.careerId.trim() : "";
  const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
  const difficulty = body.difficulty;
  const interviewType = body.interviewType;
  const generationMode = body.generationMode === undefined ? "rules" : body.generationMode;

  if (!profileTypes.has(profileType)) {
    errors.push({ field: "profileType", message: "Choose an existing student or manual demo profile." });
  }
  if (!careerId) errors.push({ field: "careerId", message: "A target career is required." });
  if (profileType === "student" && (!studentId || studentId.length > 50)) {
    errors.push({ field: "studentId", message: "Select a valid existing Student ID." });
  }
  if (profileType === "manual" && body.studentId !== undefined) {
    errors.push({ field: "studentId", message: "Manual demo profiles cannot be linked to a student record." });
  }
  if (!difficulties.has(difficulty)) {
    errors.push({ field: "difficulty", message: "Difficulty must be Beginner, Intermediate, or Advanced." });
  }
  if (!interviewTypes.has(interviewType)) {
    errors.push({ field: "interviewType", message: "Interview type must be Technical, HR, or Mixed." });
  }

  const questionCount = typeof body.questionCount === "number"
    ? body.questionCount
    : typeof body.questionCount === "string" && /^\d+$/.test(body.questionCount.trim())
      ? Number(body.questionCount)
      : Number.NaN;
  if (!Number.isInteger(questionCount) || questionCount < 3 || questionCount > 20) {
    errors.push({ field: "questionCount", message: "Choose a whole number of questions from 3 to 20." });
  }
  if (!generationModes.has(generationMode)) {
    errors.push({ field: "generationMode", message: "Generation mode must be rules or gemini." });
  }
  if (generationMode === "gemini" && body.consentToGemini !== true) {
    errors.push({ field: "consentToGemini", message: "Explicit consent is required before sending career information to Gemini." });
  }

  const rawProfile = body.profile === undefined ? {} : body.profile;
  if (!rawProfile || typeof rawProfile !== "object" || Array.isArray(rawProfile)) {
    errors.push({ field: "profile", message: "Profile must be an object." });
  }
  const rawSkills = rawProfile && typeof rawProfile === "object" && !Array.isArray(rawProfile)
    ? rawProfile.skills
    : undefined;
  const manualSkills = [];
  if (rawSkills !== undefined && (!Array.isArray(rawSkills) || rawSkills.length > 20)) {
    errors.push({ field: "profile.skills", message: "Choose at most 20 configured skills." });
  } else if (Array.isArray(rawSkills)) {
    for (const skill of rawSkills) {
      if (typeof skill !== "string" || !allowedSkills.has(skill.trim().toLocaleLowerCase())) {
        errors.push({ field: "profile.skills", message: "Skills must come from the configured career skill list." });
        continue;
      }
      const canonical = allowedSkills.get(skill.trim().toLocaleLowerCase());
      if (!manualSkills.includes(canonical)) manualSkills.push(canonical);
    }
  }
  if (profileType === "student" && manualSkills.length > 0) {
    errors.push({ field: "profile.skills", message: "Self-reported skills are only accepted for manual demo profiles; select an existing resume analysis for student evidence." });
  }

  const resumeAnalysisId = body.resumeAnalysisId === undefined || body.resumeAnalysisId === ""
    ? ""
    : typeof body.resumeAnalysisId === "string"
      ? body.resumeAnalysisId.trim()
      : "";
  if (
    body.resumeAnalysisId !== undefined &&
    body.resumeAnalysisId !== "" &&
    !uuidPattern.test(resumeAnalysisId)
  ) {
    errors.push({ field: "resumeAnalysisId", message: "Resume analysis ID is invalid." });
  }

  if (errors.length > 0) {
    throw httpError(400, "Interview generation validation failed.", errors);
  }
  const career = getCareerById(careerId);
  if (!career) throw httpError(404, "Career not found in the configured career catalog.");
  if (generationMode === "gemini" && !isGeminiConfigured()) {
    throw httpError(503, "Gemini is not configured on this server; choose rule-based questions.");
  }

  return {
    profileType,
    studentId: profileType === "student" ? studentId : "",
    career,
    difficulty,
    interviewType,
    questionCount,
    generationMode,
    manualSkills: profileType === "manual" ? manualSkills : [],
    resumeAnalysisId,
  };
}

function parseInterviewId(value) {
  if (typeof value !== "string" || !uuidPattern.test(value)) {
    throw httpError(400, "Interview session ID is invalid.");
  }
  return value;
}

async function generate(req, res) {
  const input = validateGenerationRequest(req.body);
  const profileContext = getProfileContext(input, req.user.uid);
  const questions = input.generationMode === "gemini"
    ? await generateGeminiQuestions(input)
    : buildRuleQuestions({
        career: input.career,
        difficulty: input.difficulty,
        interviewType: input.interviewType,
        questionCount: input.questionCount,
        evidenceSkills: profileContext.evidenceSkills,
        academicContext: {
          relevantSubjectSignals: profileContext.context.academic.relevantSubjects,
        },
      });

  const interview = createInterviewSession({
    ...input,
    ownerUid: req.user.uid,
    questions,
    context: profileContext.context,
    analytics: profileContext.analytics,
  });
  res.status(201).json({ interview });
}

function list(req, res) {
  res.json({ interviews: getInterviewHistory(req.user.uid) });
}

function getById(req, res) {
  const id = parseInterviewId(req.params.id);
  const interview = getInterviewSession(id, req.user.uid);
  if (!interview) throw httpError(404, "Interview session not found.");
  res.json({ interview });
}

function submitAnswer(req, res) {
  const id = parseInterviewId(req.params.id);
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Answer submission must be a JSON object.");
  }
  const questionId = typeof body.questionId === "number"
    ? body.questionId
    : typeof body.questionId === "string" && /^\d+$/.test(body.questionId.trim())
      ? Number(body.questionId)
      : Number.NaN;
  if (!Number.isSafeInteger(questionId) || questionId < 1) {
    throw httpError(400, "A valid question ID is required.");
  }
  const answer = typeof body.answer === "string" ? body.answer.trim() : "";
  if (!answer) throw httpError(400, "An answer is required before it can be submitted.");
  if (answer.length > 5000) {
    throw httpError(400, "Answers must be 5,000 characters or fewer.");
  }
  res.json({
    interview: submitInterviewAnswer(id, questionId, answer, req.user.uid),
  });
}

function complete(req, res) {
  const id = parseInterviewId(req.params.id);
  res.json({ interview: completeInterviewSession(id, req.user.uid) });
}

function remove(req, res) {
  const id = parseInterviewId(req.params.id);
  if (!deleteInterview(id, req.user.uid)) {
    throw httpError(404, "Interview session not found.");
  }
  res.json({ deleted: true, id });
}

module.exports = {
  complete,
  generate,
  getById,
  list,
  remove,
  submitAnswer,
  validateGenerationRequest,
};
