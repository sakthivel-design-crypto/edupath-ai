const crypto = require("node:crypto");
const db = require("../database/db");
const httpError = require("../middleware/httpError");
const { getAnalyticsForStudent } = require("./performanceAnalytics");
const { scoreAnswer, buildInterviewReport } = require("./interviewEvaluationService");

const selectResume = db.prepare(`
  SELECT id, analysis_json AS analysisJson
  FROM resume_analyses
  WHERE id = ? AND owner_uid = ?
`);
const insertSession = db.prepare(`
  INSERT INTO interview_sessions (
    id,
    owner_uid,
    student_record_id,
    student_public_id,
    career_id,
    career_name,
    profile_type,
    profile_label,
    difficulty,
    interview_type,
    generation_mode,
    question_count,
    context_json
  ) VALUES (
    @id,
    @ownerUid,
    @studentRecordId,
    @studentPublicId,
    @careerId,
    @careerName,
    @profileType,
    @profileLabel,
    @difficulty,
    @interviewType,
    @generationMode,
    @questionCount,
    @contextJson
  )
`);
const insertQuestion = db.prepare(`
  INSERT INTO interview_questions (
    session_id,
    sequence,
    category,
    focus_skill,
    prompt,
    answer_guidance
  ) VALUES (
    @sessionId,
    @sequence,
    @category,
    @focusSkill,
    @prompt,
    @answerGuidance
  )
`);
const selectSession = db.prepare(`
  SELECT
    id,
    student_public_id AS studentId,
    career_id AS careerId,
    career_name AS careerName,
    profile_type AS profileType,
    profile_label AS profileLabel,
    difficulty,
    interview_type AS interviewType,
    generation_mode AS generationMode,
    status,
    question_count AS questionCount,
    overall_score AS overallScore,
    context_json AS contextJson,
    report_json AS reportJson,
    created_at AS createdAt,
    updated_at AS updatedAt,
    completed_at AS completedAt
  FROM interview_sessions
  WHERE id = ? AND owner_uid = ?
`);
const selectQuestionsForSession = db.prepare(`
  SELECT
    id,
    sequence,
    category,
    focus_skill AS focusSkill,
    prompt,
    answer_guidance AS answerGuidance,
    answer_text AS answer,
    evaluation_json AS evaluationJson,
    answered_at AS answeredAt
  FROM interview_questions
  WHERE session_id = ?
    AND session_id IN (SELECT id FROM interview_sessions WHERE owner_uid = ?)
  ORDER BY sequence
`);
const selectInterviewHistory = db.prepare(`
  SELECT
    s.id,
    s.student_public_id AS studentId,
    s.career_id AS careerId,
    s.career_name AS careerName,
    s.profile_type AS profileType,
    s.profile_label AS profileLabel,
    s.difficulty,
    s.interview_type AS interviewType,
    s.generation_mode AS generationMode,
    s.status,
    s.question_count AS questionCount,
    s.overall_score AS overallScore,
    s.created_at AS createdAt,
    s.updated_at AS updatedAt,
    s.completed_at AS completedAt,
    COUNT(q.id) AS totalQuestions,
    SUM(CASE WHEN q.answer_text IS NOT NULL AND TRIM(q.answer_text) != '' THEN 1 ELSE 0 END) AS answeredCount
  FROM interview_sessions s
  LEFT JOIN interview_questions q ON q.session_id = s.id
  WHERE s.owner_uid = ?
  GROUP BY s.id
  ORDER BY s.updated_at DESC, s.id DESC
  LIMIT 100
`);
const updateQuestionAnswer = db.prepare(`
  UPDATE interview_questions
  SET answer_text = ?, evaluation_json = ?, answered_at = CURRENT_TIMESTAMP
  WHERE id = ? AND session_id = ?
`);
const touchSession = db.prepare(`
  UPDATE interview_sessions SET updated_at = CURRENT_TIMESTAMP WHERE id = ?
    AND owner_uid = ?
`);
const completeSession = db.prepare(`
  UPDATE interview_sessions
  SET
    status = 'completed',
    overall_score = ?,
    report_json = ?,
    updated_at = CURRENT_TIMESTAMP,
    completed_at = CURRENT_TIMESTAMP
  WHERE id = ? AND owner_uid = ? AND status = 'in_progress'
`);
const deleteInterviewSession = db.prepare(
  "DELETE FROM interview_sessions WHERE id = ? AND owner_uid = ?",
);

const insertSessionAndQuestions = db.transaction((session, questions) => {
  insertSession.run(session);
  for (const question of questions) {
    insertQuestion.run({
      sessionId: session.id,
      sequence: question.sequence,
      category: question.category,
      focusSkill: question.focusSkill,
      prompt: question.prompt,
      answerGuidance: question.answerGuidance,
    });
  }
});

function normalize(value) {
  return String(value).toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}

function getResumeEvidence(resumeAnalysisId, ownerUid) {
  if (!resumeAnalysisId) return null;
  const row = selectResume.get(resumeAnalysisId, ownerUid);
  if (!row) {
    throw httpError(404, "Resume analysis not found.");
  }
  const analysis = JSON.parse(row.analysisJson);
  const technical = Array.isArray(analysis.skills?.technical)
    ? analysis.skills.technical.filter((skill) => typeof skill === "string")
    : [];
  const soft = Array.isArray(analysis.skills?.soft)
    ? analysis.skills.soft.filter((skill) => typeof skill === "string")
    : [];
  return { id: row.id, skills: [...technical, ...soft] };
}

function getProfileContext({ profileType, studentId, manualSkills, resumeAnalysisId, career }, ownerUid) {
  const analytics = profileType === "student"
    ? getAnalyticsForStudent(studentId, ownerUid)
    : null;
  if (profileType === "student" && !analytics) {
    throw httpError(404, "Student not found for the supplied Student ID.");
  }
  const resume = getResumeEvidence(resumeAnalysisId, ownerUid);
  const evidenceSkills = [...new Map(
    [...manualSkills, ...(resume?.skills ?? [])].map((skill) => [normalize(skill), skill]),
  ).values()];

  const academicContext = analytics
    ? {
        available: analytics.assessmentCount > 0,
        assessmentCount: analytics.assessmentCount,
        averageScore: analytics.averageScore,
        strengths: analytics.strengths.map((item) => item.subject),
        areasForReview: analytics.weaknesses.map((item) => item.subject),
        relevantSubjects: analytics.subjectAverages
          .filter((item) => career.relevantSubjects.some((subject) => {
            const actual = normalize(item.subject);
            const configured = normalize(subject);
            return actual.includes(configured) || configured.includes(actual);
          }))
          .map(({ subject, averagePercentage, assessmentCount }) => {
            const strength = analytics.strengths.some((item) => normalize(item.subject) === normalize(subject));
            const review = analytics.weaknesses.some((item) => normalize(item.subject) === normalize(subject));
            return {
              subject,
              averagePercentage,
              assessmentCount,
              signal: review ? "review" : strength ? "strength" : "recorded",
            };
          }),
      }
    : {
        available: false,
        assessmentCount: 0,
        averageScore: null,
        strengths: [],
        areasForReview: [],
        relevantSubjects: [],
      };
  const attendanceContext = analytics
    ? {
        available: analytics.attendanceSummary.totalDays > 0,
        totalDays: analytics.attendanceSummary.totalDays,
        attendedDays: analytics.attendanceSummary.attendedDays,
        percentage: analytics.attendanceSummary.percentage,
      }
    : { available: false, totalDays: 0, attendedDays: 0, percentage: null };
  const student = analytics
    ? {
        studentId: analytics.student.studentId,
        course: analytics.student.course,
        department: analytics.student.department,
      }
    : null;

  return {
    analytics,
    evidenceSkills,
    student,
    context: {
      student,
      academic: academicContext,
      attendance: attendanceContext,
      resume: resume ? { analysisId: resume.id, detectedSkills: resume.skills } : null,
      selfReportedSkills: manualSkills,
      evidenceSkills,
      note: "Academic and attendance information is included only when present in stored records. Selected resume skills and self-reported skills are evidence, not proof of proficiency. No personal identifiers, marks, attendance, or resume text are sent to Gemini.",
    },
  };
}

function parseEvaluation(row) {
  return row.evaluationJson ? JSON.parse(row.evaluationJson) : null;
}

function serializeQuestion(row) {
  const evaluation = parseEvaluation(row);
  const answered = typeof row.answer === "string" && row.answer.trim().length > 0;
  return {
    id: row.id,
    sequence: row.sequence,
    category: row.category,
    focusSkill: row.focusSkill,
    prompt: row.prompt,
    answer: row.answer,
    answerSubmitted: answered,
    answerGuidance: answered ? row.answerGuidance : null,
    evaluation,
    answeredAt: row.answeredAt,
  };
}

function serializeSession(row, ownerUid) {
  const questions = selectQuestionsForSession.all(row.id, ownerUid).map(serializeQuestion);
  const answeredCount = questions.filter((question) => question.answerSubmitted).length;
  return {
    id: row.id,
    studentId: row.studentId,
    careerId: row.careerId,
    careerName: row.careerName,
    profileType: row.profileType,
    profileLabel: row.profileLabel,
    difficulty: row.difficulty,
    interviewType: row.interviewType,
    generationMode: row.generationMode,
    status: row.status,
    questionCount: row.questionCount,
    answeredCount,
    unansweredCount: questions.length - answeredCount,
    progressPercentage: questions.length === 0
      ? 0
      : Math.round((answeredCount / questions.length) * 100),
    overallScore: row.overallScore,
    context: JSON.parse(row.contextJson),
    report: row.reportJson ? JSON.parse(row.reportJson) : null,
    questions,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    completedAt: row.completedAt,
  };
}

function createInterviewSession({ career, profileType, studentId, difficulty, interviewType, generationMode, questions, context, analytics, ownerUid }) {
  const id = crypto.randomUUID();
  const profileLabel = profileType === "student" ? "Existing student record" : "Manual demo profile";
  insertSessionAndQuestions({
    id,
    ownerUid,
    studentRecordId: analytics?.student.id ?? null,
    studentPublicId: profileType === "student" ? studentId : null,
    careerId: career.id,
    careerName: career.name,
    profileType,
    profileLabel,
    difficulty,
    interviewType,
    generationMode,
    questionCount: questions.length,
    contextJson: JSON.stringify(context),
  }, questions);
  return getInterviewSession(id, ownerUid);
}

function getInterviewHistory(ownerUid) {
  return selectInterviewHistory.all(ownerUid).map((row) => {
    const answeredCount = row.answeredCount ?? 0;
    return {
      id: row.id,
      studentId: row.studentId,
      careerId: row.careerId,
      careerName: row.careerName,
      profileType: row.profileType,
      profileLabel: row.profileLabel,
      difficulty: row.difficulty,
      interviewType: row.interviewType,
      generationMode: row.generationMode,
      status: row.status,
      questionCount: row.questionCount,
      answeredCount,
      unansweredCount: row.questionCount - answeredCount,
      progressPercentage: row.questionCount === 0
        ? 0
        : Math.round((answeredCount / row.questionCount) * 100),
      overallScore: row.overallScore,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      completedAt: row.completedAt,
    };
  });
}

function getInterviewSession(id, ownerUid) {
  const row = selectSession.get(id, ownerUid);
  return row ? serializeSession(row, ownerUid) : null;
}

function submitInterviewAnswer(sessionId, questionId, answer, ownerUid) {
  const session = selectSession.get(sessionId, ownerUid);
  if (!session) throw httpError(404, "Interview session not found.");
  if (session.status !== "in_progress") {
    throw httpError(409, "Completed interviews cannot be changed.");
  }
  const question = selectQuestionsForSession.all(sessionId, ownerUid)
    .find((item) => item.id === questionId);
  if (!question) throw httpError(404, "Interview question not found in this session.");

  const evaluation = scoreAnswer(
    {
      category: question.category,
      focusSkill: question.focusSkill,
      answerGuidance: question.answerGuidance,
    },
    answer,
  );
  const updateTransaction = db.transaction(() => {
    updateQuestionAnswer.run(answer, JSON.stringify(evaluation), questionId, sessionId);
    touchSession.run(sessionId, ownerUid);
  });
  updateTransaction();
  return getInterviewSession(sessionId, ownerUid);
}

function completeInterviewSession(sessionId, ownerUid) {
  const session = selectSession.get(sessionId, ownerUid);
  if (!session) throw httpError(404, "Interview session not found.");
  if (session.status === "completed") return serializeSession(session, ownerUid);
  const questionRows = selectQuestionsForSession.all(sessionId, ownerUid);
  const questions = questionRows.map(serializeQuestion);
  const answeredCount = questions.filter((question) => question.answerSubmitted).length;
  if (answeredCount !== questions.length) {
    throw httpError(409, "Submit an answer for every question before finishing the interview.", [
      { field: "answers", message: `${questions.length - answeredCount} question(s) remain unanswered.` },
    ]);
  }

  const report = buildInterviewReport(questions.map((question) => ({
    ...question,
    evaluation: question.evaluation,
  })));
  const completeTransaction = db.transaction(() => {
    completeSession.run(report.overallScore, JSON.stringify(report), sessionId, ownerUid);
  });
  completeTransaction();
  return getInterviewSession(sessionId, ownerUid);
}

function deleteInterview(id, ownerUid) {
  return deleteInterviewSession.run(id, ownerUid).changes > 0;
}

module.exports = {
  completeInterviewSession,
  createInterviewSession,
  deleteInterview,
  getInterviewHistory,
  getInterviewSession,
  getProfileContext,
  submitInterviewAnswer,
};
