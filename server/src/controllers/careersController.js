const crypto = require("node:crypto");
const { careerOptions, getCareerById, getPublicCareers } = require("../config/careerCatalog");
const httpError = require("../middleware/httpError");
const { addGeminiCareerInsights } = require("../services/careerAiService");
const { isGeminiConfigured } = require("../services/geminiService");
const {
  buildRecommendations,
  getCareerContext,
  getRecommendationHistory,
  getResumeOptions,
  getStudentOptionList,
  saveRecommendation,
} = require("../services/careerRecommendationService");

const listFields = [
  ["interests", careerOptions.interests],
  ["preferredIndustries", careerOptions.industries],
  ["preferredDomains", careerOptions.domains],
  ["skills", careerOptions.skills],
];
const educationLevels = new Set(careerOptions.educationLevels);
const careerGoals = new Set(careerOptions.careerGoals);

function getCanonicalList(value, field, allowedValues, errors) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20) {
    errors.push({ field, message: "Must be a list of at most 20 configured options." });
    return [];
  }
  const byNormalized = new Map(allowedValues.map((item) => [item.toLocaleLowerCase(), item]));
  const result = [];
  for (const item of value) {
    if (typeof item !== "string" || !byNormalized.has(item.trim().toLocaleLowerCase())) {
      errors.push({ field, message: `Contains an unsupported ${field} option.` });
      continue;
    }
    const canonical = byNormalized.get(item.trim().toLocaleLowerCase());
    if (!result.includes(canonical)) result.push(canonical);
  }
  return result;
}

function validateProfile(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Career recommendation validation failed.", [
      { field: "form", message: "A JSON object is required." },
    ]);
  }
  const errors = [];
  const rawProfile = body.profile === undefined ? {} : body.profile;
  if (!rawProfile || typeof rawProfile !== "object" || Array.isArray(rawProfile)) {
    throw httpError(400, "Career recommendation validation failed.", [
      { field: "profile", message: "A profile object is required." },
    ]);
  }

  const profile = {};
  for (const [field, allowedValues] of listFields) {
    profile[field] = getCanonicalList(rawProfile[field], field, allowedValues, errors);
  }

  let educationLevel = "";
  if (rawProfile.educationLevel !== undefined) {
    if (typeof rawProfile.educationLevel !== "string") {
      errors.push({ field: "educationLevel", message: "Education level must be text." });
    } else {
      educationLevel = rawProfile.educationLevel.trim();
      if (educationLevel && !educationLevels.has(educationLevel)) {
        errors.push({ field: "educationLevel", message: "Choose a configured education level." });
      }
    }
  }
  profile.educationLevel = educationLevel;

  const qualification = rawProfile.qualification === undefined
    ? ""
    : typeof rawProfile.qualification === "string"
      ? rawProfile.qualification.replace(/[\u0000-\u001f\u007f]/g, " ").trim()
      : "";
  if (rawProfile.qualification !== undefined && typeof rawProfile.qualification !== "string") {
    errors.push({ field: "qualification", message: "Qualification must be text." });
  } else if (qualification.length > 120) {
    errors.push({ field: "qualification", message: "Qualification must be 120 characters or fewer." });
  }
  profile.qualification = qualification.slice(0, 120);

  let careerGoal = "";
  if (rawProfile.careerGoal !== undefined) {
    if (typeof rawProfile.careerGoal !== "string") {
      errors.push({ field: "careerGoal", message: "Career goal must be text." });
    } else {
      careerGoal = rawProfile.careerGoal.trim();
      if (careerGoal && !careerGoals.has(careerGoal)) {
        errors.push({ field: "careerGoal", message: "Choose a configured career goal." });
      }
    }
  }
  profile.careerGoal = careerGoal;

  const studentId = body.studentId === undefined
    ? ""
    : typeof body.studentId === "string"
      ? body.studentId.trim()
      : "";
  if (body.studentId !== undefined && (!studentId || studentId.length > 50)) {
    errors.push({ field: "studentId", message: "Student ID must be text of 1 to 50 characters." });
  }

  const resumeAnalysisId = body.resumeAnalysisId === undefined
    ? ""
    : typeof body.resumeAnalysisId === "string"
      ? body.resumeAnalysisId.trim()
      : "";
  if (body.resumeAnalysisId !== undefined && (
    !resumeAnalysisId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(resumeAnalysisId)
  )) {
    errors.push({ field: "resumeAnalysisId", message: "Resume analysis ID is invalid." });
  }

  const analysisMode = body.analysisMode === undefined ? "rules" : body.analysisMode;
  if (analysisMode !== "rules" && analysisMode !== "gemini") {
    errors.push({ field: "analysisMode", message: "Analysis mode must be rules or gemini." });
  }
  if (analysisMode === "gemini" && body.consentToGemini !== true) {
    errors.push({ field: "consentToGemini", message: "Explicit consent is required before sending profile preferences to Gemini." });
  }

  if (errors.length > 0) {
    throw httpError(400, "Career recommendation validation failed.", errors);
  }
  const hasProfile = Boolean(
    profile.interests.length ||
    profile.preferredIndustries.length ||
    profile.preferredDomains.length ||
    profile.skills.length ||
    profile.educationLevel ||
    profile.qualification ||
    profile.careerGoal,
  );
  if (!hasProfile && !studentId && !resumeAnalysisId) {
    throw httpError(400, "Add at least one profile preference, skill, education detail, student record, or resume analysis.");
  }

  return { profile, studentId, resumeAnalysisId, analysisMode };
}

function getCareers(req, res) {
  const resumes = getResumeOptions(req.user.uid);
  res.json({
    careers: getPublicCareers(),
    options: careerOptions,
    students: getStudentOptionList(req.user.uid),
    resumeAnalyses: resumes,
    demoData: true,
    aiAvailable: isGeminiConfigured(),
    disclaimer: "Career descriptions, requirements, roadmaps, and scoring are configurable demo data, not job-market forecasts or official hiring requirements.",
  });
}

function getCareer(req, res) {
  const career = getCareerById(req.params.id);
  if (!career) throw httpError(404, "Career not found.");
  res.json({ career });
}

async function recommendCareers(req, res) {
  const validated = validateProfile(req.body);
  const context = getCareerContext(
    validated.studentId,
    validated.resumeAnalysisId,
    req.user.uid,
  );
  if (validated.studentId && !context.student) {
    throw httpError(404, "Student not found for the supplied Student ID.");
  }
  if (validated.resumeAnalysisId && !context.resume) {
    throw httpError(404, "Resume analysis not found.");
  }
  if (validated.analysisMode === "gemini" && !isGeminiConfigured()) {
    throw httpError(503, "Gemini is not configured on this server; choose rule-based recommendations.");
  }

  const result = buildRecommendations({
    profile: validated.profile,
    studentContext: context.studentContext,
    resume: context.resume,
  });
  const recordId = crypto.randomUUID();
  const response = {
    id: recordId,
    createdAt: new Date().toISOString(),
    analysisMode: "rules",
    analysisLabel: "Explainable rule-based demo recommendations",
    historySaved: Boolean(context.student),
    ...result,
  };

  if (validated.analysisMode === "gemini") {
    response.aiInsights = await addGeminiCareerInsights(
      validated.profile,
      response.recommendations,
    );
    response.analysisMode = "gemini";
    response.analysisLabel = response.aiInsights.analysisLabel;
  }

  if (context.student) {
    saveRecommendation({
      id: recordId,
      ownerUid: req.user.uid,
      studentRecordId: context.student.id,
      resumeAnalysisId: validated.resumeAnalysisId || null,
      profile: validated.profile,
      result: response,
      engineMode: validated.analysisMode,
    });
  }
  res.status(201).json({ recommendation: response });
}

function compareCareers(req, res) {
  const careerIds = req.body?.careerIds;
  if (
    !Array.isArray(careerIds) ||
    careerIds.length < 2 ||
    careerIds.length > 5 ||
    careerIds.some((id) => typeof id !== "string") ||
    new Set(careerIds).size !== careerIds.length
  ) {
    throw httpError(400, "Choose between 2 and 5 different configured careers to compare.");
  }
  const careers = careerIds.map((id) => getCareerById(id));
  if (careers.some((career) => !career)) {
    throw httpError(400, "One or more selected careers are not configured.");
  }
  res.json({
    careers,
    disclaimer: "Comparison details are demo career information and should be checked against current institutional and employer requirements.",
  });
}

function getStudentRecommendationHistory(req, res) {
  const studentId = typeof req.params.studentId === "string"
    ? req.params.studentId.trim()
    : "";
  if (!studentId || studentId.length > 50) {
    throw httpError(400, "A valid Student ID is required.");
  }
  if (!getCareerContext(studentId, "", req.user.uid).student) {
    throw httpError(404, "Student not found.");
  }
  res.json({
    recommendations: getRecommendationHistory(studentId, req.user.uid),
  });
}

module.exports = {
  compareCareers,
  getCareer,
  getCareers,
  getStudentRecommendationHistory,
  recommendCareers,
  validateProfile,
};
