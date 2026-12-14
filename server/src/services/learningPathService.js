const crypto = require("node:crypto");
const db = require("../database/db");
const { rules: performanceRules } = require("../config/performanceRules");
const { getAnalyticsForStudent } = require("./performanceAnalytics");

const selectResume = db.prepare(`
  SELECT id, analysis_json AS analysisJson
  FROM resume_analyses
  WHERE id = ? AND owner_uid = ?
`);
const insertLearningPath = db.prepare(`
  INSERT INTO learning_paths (
    id,
    owner_uid,
    student_record_id,
    student_public_id,
    career_id,
    career_name,
    profile_type,
    profile_label,
    plan_json
  ) VALUES (
    @id,
    @ownerUid,
    @studentRecordId,
    @studentPublicId,
    @careerId,
    @careerName,
    @profileType,
    @profileLabel,
    @planJson
  )
`);
const selectAllLearningPaths = db.prepare(`
  SELECT
    id,
    owner_uid AS ownerUid,
    student_public_id AS studentId,
    career_id AS careerId,
    career_name AS careerName,
    profile_type AS profileType,
    profile_label AS profileLabel,
    plan_json AS planJson,
    created_at AS createdAt,
    updated_at AS updatedAt
  FROM learning_paths
  WHERE owner_uid = ?
  ORDER BY created_at DESC, id DESC
  LIMIT 100
`);
const selectLearningPathById = db.prepare(`
  SELECT
    id,
    owner_uid AS ownerUid,
    student_public_id AS studentId,
    career_id AS careerId,
    career_name AS careerName,
    profile_type AS profileType,
    profile_label AS profileLabel,
    plan_json AS planJson,
    created_at AS createdAt,
    updated_at AS updatedAt
  FROM learning_paths
  WHERE id = ? AND owner_uid = ?
`);
const updateLearningPathPlan = db.prepare(`
  UPDATE learning_paths
  SET plan_json = ?, updated_at = CURRENT_TIMESTAMP
  WHERE id = ? AND owner_uid = ?
`);
const deleteLearningPathStatement = db.prepare(
  "DELETE FROM learning_paths WHERE id = ? AND owner_uid = ?",
);

const taskStatuses = new Set(["Not Started", "In Progress", "Completed"]);
const estimatedDurations = [
  "2–3 weeks (demo estimate)",
  "3–4 weeks (demo estimate)",
  "2–3 weeks (demo estimate)",
];

function normalize(value) {
  return String(value).toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}

function parseResumeSkills(resumeId, ownerUid) {
  if (!resumeId) return { resume: null, skills: [] };
  const row = selectResume.get(resumeId, ownerUid);
  if (!row) {
    const error = new Error("Resume analysis not found.");
    error.status = 404;
    throw error;
  }
  const analysis = JSON.parse(row.analysisJson);
  const skills = [
    ...(Array.isArray(analysis.skills?.technical) ? analysis.skills.technical : []),
    ...(Array.isArray(analysis.skills?.soft) ? analysis.skills.soft : []),
  ].filter((skill) => typeof skill === "string" && skill.trim());
  return {
    resume: { id: row.id },
    skills,
  };
}

function getAcademicContext(analytics, career) {
  if (!analytics) {
    return {
      available: false,
      assessmentCount: 0,
      averageScore: null,
      strengths: [],
      weaknesses: [],
      relevantSubjectSignals: [],
      learningGaps: [],
      note: "Manual demo profile: no student marks or academic history were assumed.",
    };
  }

  const strengths = analytics.strengths.map((item) => item.subject);
  const weaknesses = analytics.weaknesses.map((item) => item.subject);
  const relevant = analytics.subjectAverages.filter((item) =>
    career.relevantSubjects.some((subject) => {
      const observed = normalize(item.subject);
      const configured = normalize(subject);
      return observed.includes(configured) || configured.includes(observed);
    }),
  );
  const strengthSet = new Set(strengths.map(normalize));
  const weaknessSet = new Set(weaknesses.map(normalize));
  const relevantSubjectSignals = relevant.map((item) => ({
    subject: item.subject,
    averagePercentage: item.averagePercentage,
    assessmentCount: item.assessmentCount,
    signal: weaknessSet.has(normalize(item.subject))
      ? "review"
      : strengthSet.has(normalize(item.subject))
        ? "strength"
        : "recorded",
  }));
  const learningGaps = relevantSubjectSignals
    .filter((item) => item.signal === "review")
    .map((item) => item.subject);

  return {
    available: analytics.assessmentCount > 0,
    assessmentCount: analytics.assessmentCount,
    averageScore: analytics.averageScore,
    strengths,
    weaknesses,
    relevantSubjectSignals,
    learningGaps,
    note: `Strength and review labels follow the existing performance analytics demo grading rules (${performanceRules.gradeC}% review threshold).`,
  };
}

function getAttendanceContext(analytics) {
  if (!analytics) {
    return {
      available: false,
      totalDays: 0,
      attendedDays: 0,
      percentage: null,
      pacingNote: "No attendance data was supplied; no attendance context was assumed.",
    };
  }
  const summary = analytics.attendanceSummary;
  let pacingNote = "No attendance records are available; no attendance context was assumed.";
  if (summary.totalDays > 0 && summary.percentage < performanceRules.attendanceTarget) {
    pacingNote = `Recorded attendance is below the existing demo target of ${performanceRules.attendanceTarget}%. Consider a manageable weekly study routine and available support; attendance is context only, not a skill score.`;
  } else if (summary.totalDays > 0) {
    pacingNote = `Recorded attendance is ${summary.percentage}%; shown as planning context only and not used as a skill score.`;
  }
  return {
    available: summary.totalDays > 0,
    totalDays: summary.totalDays,
    attendedDays: summary.attendedDays,
    percentage: summary.percentage,
    pacingNote,
  };
}

function createStages(career, evidenceSkills, missingSkills, academicContext) {
  const evidenceSet = new Set(evidenceSkills.map(normalize));
  const coveredSkills = new Set(
    career.roadmap.flatMap((step) => step.skills).map(normalize),
  );
  const additionalSkills = [
    ...career.requiredTechnicalSkills,
    ...career.requiredSoftSkills,
  ].filter((skill, index, skills) =>
    !coveredSkills.has(normalize(skill)) &&
    skills.findIndex((entry) => normalize(entry) === normalize(skill)) === index,
  );

  return career.roadmap.map((step, index) => {
    const skills = [...step.skills];
    if (index === 0) skills.push(...additionalSkills);
    const uniqueSkills = [...new Map(skills.map((skill) => [normalize(skill), skill])).values()];
    const tasks = uniqueSkills.map((skill, skillIndex) => ({
      id: `stage-${index + 1}-skill-${skillIndex + 1}`,
      type: "skill",
      title: `Practice ${skill}`,
      status: "Not Started",
      evidenced: evidenceSet.has(normalize(skill)),
      gap: missingSkills.some((missing) => normalize(missing) === normalize(skill)),
    }));
    tasks.push(
      {
        id: `stage-${index + 1}-project`,
        type: "project",
        title: step.project,
        status: "Not Started",
      },
      {
        id: `stage-${index + 1}-milestone`,
        type: "milestone",
        title: step.milestone,
        status: "Not Started",
      },
    );

    return {
      id: `stage-${index + 1}`,
      sequence: index + 1,
      title: step.title,
      requiredSkills: uniqueSkills,
      learningTopics: uniqueSkills.map((skill) => `${skill}: foundations and practical application`),
      project: step.project,
      certifications: step.certifications.map((name) => ({
        name,
        label: "Optional demo suggestion",
      })),
      resources: step.resources.map((name) => ({
        name,
        label: "Suggested resource; availability may vary",
      })),
      estimatedDuration: estimatedDurations[index % estimatedDurations.length],
      expectedOutcome: `Apply the stage skills in a practical project and explain: ${step.milestone}`,
      milestone: step.milestone,
      academicFocus: academicContext.learningGaps,
      tasks,
      progress: getStageProgress(tasks),
    };
  });
}

function getStageProgress(tasks) {
  const completedTasks = tasks.filter((task) => task.status === "Completed").length;
  return {
    totalTasks: tasks.length,
    completedTasks,
    remainingTasks: tasks.length - completedTasks,
    percentage: tasks.length === 0 ? 0 : Math.round((completedTasks / tasks.length) * 100),
  };
}

function getPathProgress(stages) {
  const tasks = stages.flatMap((stage) => stage.tasks);
  return getStageProgress(tasks);
}

function serializePath(row) {
  const plan = JSON.parse(row.planJson);
  return {
    id: row.id,
    studentId: row.studentId,
    careerId: row.careerId,
    careerName: row.careerName,
    profileType: row.profileType,
    profileLabel: row.profileLabel,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...plan,
    progress: getPathProgress(plan.stages),
  };
}

function summarizePath(row) {
  const path = serializePath(row);
  return {
    id: path.id,
    studentId: path.studentId,
    careerId: path.careerId,
    careerName: path.careerName,
    profileType: path.profileType,
    profileLabel: path.profileLabel,
    createdAt: path.createdAt,
    updatedAt: path.updatedAt,
    missingSkillCount: path.learningGaps.missingSkills.length,
    progress: path.progress,
  };
}

function generateLearningPath({ profileType, studentId, career, profile, resumeAnalysisId, ownerUid }) {
  const analytics = profileType === "student"
    ? getAnalyticsForStudent(studentId, ownerUid)
    : null;
  if (profileType === "student" && !analytics) {
    const error = new Error("Student not found for the supplied Student ID.");
    error.status = 404;
    throw error;
  }

  const { resume, skills: resumeSkills } = parseResumeSkills(resumeAnalysisId, ownerUid);
  const profileSkills = profileType === "manual" ? profile.skills : [];
  const evidenceSkills = [...new Map(
    [...profileSkills, ...resumeSkills].map((skill) => [normalize(skill), skill]),
  ).values()];
  const requiredSkills = [...new Map(
    [...career.requiredTechnicalSkills, ...career.requiredSoftSkills]
      .map((skill) => [normalize(skill), skill]),
  ).values()];
  const matchedSkills = requiredSkills.filter((skill) =>
    evidenceSkills.some((evidence) => normalize(evidence) === normalize(skill)),
  );
  const missingSkills = requiredSkills.filter((skill) =>
    !matchedSkills.some((matched) => normalize(matched) === normalize(skill)),
  );
  const academicContext = getAcademicContext(analytics, career);
  const attendanceContext = getAttendanceContext(analytics);
  const stages = createStages(career, evidenceSkills, missingSkills, academicContext);
  const student = analytics
    ? {
        studentId: analytics.student.studentId,
        course: analytics.student.course,
        department: analytics.student.department,
        academicYear: analytics.student.academicYear,
        semester: analytics.student.semester,
      }
    : null;
  const id = crypto.randomUUID();
  const path = {
    student,
    sources: {
      academic: {
        available: academicContext.available,
        assessmentCount: academicContext.assessmentCount,
      },
      attendance: {
        available: attendanceContext.available,
        totalDays: attendanceContext.totalDays,
        percentage: attendanceContext.percentage,
      },
      resume: resume
        ? { available: true, analysisId: resume.id, detectedSkillCount: resumeSkills.length }
        : { available: false, detectedSkillCount: 0 },
      selfReportedSkills: profileSkills,
    },
    learningGaps: {
      requiredSkills,
      evidencedSkills: evidenceSkills,
      matchingSkills: matchedSkills,
      missingSkills,
      academicSubjectsForReview: academicContext.learningGaps,
    },
    academicContext,
    attendanceContext,
    stages,
    disclaimer: "Rule-based demo learning path built from the selected career catalog and available records. Durations, resources, certifications, and outcomes are suggestions, not official requirements. Resume-detected skills are evidence only and are not treated as completed learning.",
  };
  const profileLabel = profileType === "student"
    ? "Existing student record"
    : "Manual demo profile";

  insertLearningPath.run({
    id,
    ownerUid,
    studentRecordId: analytics?.student.id ?? null,
    studentPublicId: student?.studentId ?? null,
    careerId: career.id,
    careerName: career.name,
    profileType,
    profileLabel,
    planJson: JSON.stringify(path),
  });

  return serializePath(selectLearningPathById.get(id, ownerUid));
}

function listLearningPaths(ownerUid) {
  return selectAllLearningPaths.all(ownerUid).map(summarizePath);
}

function getLearningPath(id, ownerUid) {
  const row = selectLearningPathById.get(id, ownerUid);
  return row ? serializePath(row) : null;
}

function updateLearningPathProgress(id, updates, ownerUid) {
  const row = selectLearningPathById.get(id, ownerUid);
  if (!row) return null;
  const plan = JSON.parse(row.planJson);
  const taskMap = new Map(
    plan.stages.flatMap((stage) => stage.tasks.map((task) => [task.id, task])),
  );
  const errors = [];
  const seen = new Set();
  for (const [index, update] of updates.entries()) {
    if (!update || typeof update !== "object" || Array.isArray(update)) {
      errors.push({ field: `updates[${index}]`, message: "Each update must be an object." });
      continue;
    }
    if (typeof update.taskId !== "string" || !taskMap.has(update.taskId)) {
      errors.push({ field: `updates[${index}].taskId`, message: "Task does not belong to this learning path." });
      continue;
    }
    if (seen.has(update.taskId)) {
      errors.push({ field: `updates[${index}].taskId`, message: "A task can only be updated once per request." });
      continue;
    }
    seen.add(update.taskId);
    if (!taskStatuses.has(update.status)) {
      errors.push({
        field: `updates[${index}].status`,
        message: "Status must be Not Started, In Progress, or Completed.",
      });
    }
  }
  if (errors.length > 0) {
    const error = new Error("Learning path progress validation failed.");
    error.status = 400;
    error.details = errors;
    throw error;
  }

  for (const update of updates) {
    taskMap.get(update.taskId).status = update.status;
  }
  for (const stage of plan.stages) {
    stage.progress = getStageProgress(stage.tasks);
  }
  updateLearningPathPlan.run(JSON.stringify(plan), id, ownerUid);
  return serializePath(selectLearningPathById.get(id, ownerUid));
}

function deleteLearningPath(id, ownerUid) {
  return deleteLearningPathStatement.run(id, ownerUid).changes > 0;
}

module.exports = {
  deleteLearningPath,
  generateLearningPath,
  getLearningPath,
  listLearningPaths,
  updateLearningPathProgress,
};
