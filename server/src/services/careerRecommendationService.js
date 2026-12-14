const db = require("../database/db");
const { getPublicCareers } = require("../config/careerCatalog");

const selectStudent = db.prepare(`
  SELECT
    id,
    student_id AS studentId,
    department,
    course,
    academic_year AS academicYear,
    semester
  FROM students
  WHERE student_id = ? AND owner_uid = ?
`);
const selectStudentOptions = db.prepare(`
  SELECT student_id AS studentId, full_name AS fullName, department, course
  FROM students
  WHERE owner_uid = ?
  ORDER BY full_name COLLATE NOCASE, student_id COLLATE NOCASE
`);
const selectSubjectAverages = db.prepare(`
  SELECT
    subject,
    ROUND(100.0 * SUM(total_marks) / SUM(total_possible), 1) AS averagePercentage,
    COUNT(*) AS assessmentCount
  FROM performance_records
  WHERE student_id = ?
  GROUP BY subject COLLATE NOCASE
  ORDER BY subject COLLATE NOCASE
`);
const selectPerformanceCount = db.prepare(`
  SELECT COUNT(*) AS recordCount
  FROM performance_records
  WHERE student_id = ?
`);
const selectAttendanceSummary = db.prepare(`
  SELECT
    COUNT(*) AS totalDays,
    COALESCE(SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END), 0) AS attendedDays
  FROM attendance_records
  WHERE student_id = ?
`);
const selectResume = db.prepare(`
  SELECT
    id,
    original_name AS fileName,
    created_at AS createdAt,
    analysis_json AS analysisJson
  FROM resume_analyses
  WHERE id = ? AND owner_uid = ?
`);
const selectResumeOptions = db.prepare(`
  SELECT id, original_name AS fileName, created_at AS createdAt, analysis_json AS analysisJson
  FROM resume_analyses
  WHERE owner_uid = ?
  ORDER BY created_at DESC, id DESC
`);
const insertRecommendation = db.prepare(`
  INSERT INTO career_recommendations (
    id,
    owner_uid,
    student_id,
    resume_analysis_id,
    input_json,
    result_json,
    engine_mode
  ) VALUES (
    @id,
    @ownerUid,
    @studentRecordId,
    @resumeAnalysisId,
    @inputJson,
    @resultJson,
    @engineMode
  )
`);
const selectRecommendationsForStudent = db.prepare(`
  SELECT
    r.id,
    s.student_id AS studentId,
    r.resume_analysis_id AS resumeAnalysisId,
    r.engine_mode AS analysisMode,
    r.result_json AS resultJson,
    r.created_at AS createdAt
  FROM career_recommendations r
  JOIN students s ON s.id = r.student_id
  WHERE s.student_id = ? AND s.owner_uid = ? AND r.owner_uid = s.owner_uid
  ORDER BY r.created_at DESC, r.id DESC
  LIMIT 50
`);

function normalize(value) {
  return String(value).toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}

function hasValue(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function scoreCriterion(name, weight, score, explanation) {
  const roundedScore = Math.round(score);
  return {
    name,
    weight,
    score: roundedScore,
    contribution: Math.round(weight * roundedScore) / 100,
    explanation,
    included: true,
  };
}

function excludedCriterion(name, weight, explanation) {
  return { name, weight, score: null, contribution: 0, explanation, included: false };
}

function getStudentContext(student) {
  if (!student) return null;
  const subjectAverages = selectSubjectAverages.all(student.id);
  const performance = selectPerformanceCount.get(student.id);
  const attendance = selectAttendanceSummary.get(student.id);
  return {
    student: {
      studentId: student.studentId,
      department: student.department,
      course: student.course,
      academicYear: student.academicYear,
      semester: student.semester,
    },
    subjectAverages,
    performanceRecordCount: performance.recordCount,
    attendanceSummary: {
      totalDays: attendance.totalDays,
      attendedDays: attendance.attendedDays,
      percentage: attendance.totalDays === 0
        ? null
        : Math.round((attendance.attendedDays / attendance.totalDays) * 1000) / 10,
    },
  };
}

function getResumeData(row) {
  if (!row) return null;
  const analysis = JSON.parse(row.analysisJson);
  return {
    id: row.id,
    fileName: row.fileName,
    createdAt: row.createdAt,
    skills: {
      technical: Array.isArray(analysis.skills?.technical) ? analysis.skills.technical : [],
      soft: Array.isArray(analysis.skills?.soft) ? analysis.skills.soft : [],
    },
  };
}

function getResumeOptions(ownerUid) {
  return selectResumeOptions.all(ownerUid).map((row) => {
    const resume = getResumeData(row);
    return {
      id: resume.id,
      fileName: resume.fileName,
      createdAt: resume.createdAt,
      skills: resume.skills,
    };
  });
}

function getAcademicSubjectSignal(career, subjectAverages) {
  const matched = subjectAverages.filter((record) =>
    career.relevantSubjects.some((subject) => {
      const recordSubject = normalize(record.subject);
      const careerSubject = normalize(subject);
      return recordSubject.includes(careerSubject) || careerSubject.includes(recordSubject);
    }),
  );
  if (matched.length === 0) return null;
  const average = matched.reduce((sum, record) => sum + record.averagePercentage, 0) / matched.length;
  return {
    averagePercentage: Math.round(average * 10) / 10,
    subjects: matched.map(({ subject, averagePercentage, assessmentCount }) => ({
      subject,
      averagePercentage,
      assessmentCount,
    })),
  };
}

function getEducationSignal(career, profile, student) {
  const level = profile.educationLevel || (student ? "Currently studying" : "");
  const qualification = [
    profile.qualification,
    student?.course,
    student?.department,
  ].filter(Boolean).join(" ");
  if (!level && !qualification) return null;

  const normalizedQualification = normalize(qualification);
  const related = career.relatedCourses.some((course) =>
    normalizedQualification.includes(normalize(course)),
  );
  const score = related ? 100 : qualification ? 55 : 75;
  return {
    score,
    explanation: related
      ? "The supplied or enrolled course information aligns with a configured related study area."
      : level
        ? `${level} was supplied; course-to-role alignment is not inferred as an official requirement.`
        : "A qualification was supplied; its relevance is not inferred as an official requirement.",
  };
}

function overlapScore(selected, configured) {
  const configuredValues = new Set(configured.map(normalize));
  const matches = selected.filter((item) => configuredValues.has(normalize(item)));
  return {
    score: selected.length === 0 ? 0 : (matches.length / selected.length) * 100,
    matches,
  };
}

function buildRecommendation(career, profile, studentContext, resume) {
  const student = studentContext?.student ?? null;
  const manualSkills = profile.skills;
  const resumeSkills = resume
    ? [...resume.skills.technical, ...resume.skills.soft]
    : [];
  const allSkills = [...new Map(
    [...manualSkills, ...resumeSkills].map((skill) => [normalize(skill), skill]),
  ).values()];
  const requiredSkills = [...career.requiredTechnicalSkills, ...career.requiredSoftSkills];
  const matchedSkills = requiredSkills.filter((skill) =>
    allSkills.some((available) => normalize(available) === normalize(skill)),
  );
  const missingSkills = requiredSkills.filter((skill) =>
    !matchedSkills.some((matched) => normalize(matched) === normalize(skill)),
  );
  const criteria = [];

  if (profile.interests.length > 0) {
    const match = overlapScore(profile.interests, career.interests);
    criteria.push(scoreCriterion(
      "Interests",
      20,
      match.score,
      `${match.matches.length} of ${profile.interests.length} selected interests align with this demo role profile.`,
    ));
  } else {
    criteria.push(excludedCriterion("Interests", 20, "No interests were supplied; this signal is excluded."));
  }

  if (profile.preferredIndustries.length > 0) {
    const match = overlapScore(profile.preferredIndustries, career.industry);
    criteria.push(scoreCriterion(
      "Preferred industry",
      10,
      match.score,
      `${match.matches.length} selected industry preferences align with the configured role dataset.`,
    ));
  } else {
    criteria.push(excludedCriterion("Preferred industry", 10, "No industry preference was supplied; this signal is excluded."));
  }

  if (profile.preferredDomains.length > 0) {
    const match = overlapScore(profile.preferredDomains, career.domains);
    criteria.push(scoreCriterion(
      "Preferred domain",
      10,
      match.score,
      `${match.matches.length} selected work domains align with the configured role dataset.`,
    ));
  } else {
    criteria.push(excludedCriterion("Preferred domain", 10, "No work domain was supplied; this signal is excluded."));
  }

  if (profile.careerGoal) {
    const match = overlapScore([profile.careerGoal], career.goals);
    criteria.push(scoreCriterion(
      "Career goal",
      10,
      match.score,
      match.matches.length > 0
        ? "The selected goal aligns with a configured role outcome."
        : "The selected goal does not directly match this role's configured outcomes.",
    ));
  } else {
    criteria.push(excludedCriterion("Career goal", 10, "No career goal was supplied; this signal is excluded."));
  }

  if (manualSkills.length > 0) {
    const matching = requiredSkills.filter((skill) =>
      manualSkills.some((available) => normalize(available) === normalize(skill)),
    );
    criteria.push(scoreCriterion(
      "Selected skills",
      20,
      (matching.length / requiredSkills.length) * 100,
      `${matching.length} of ${requiredSkills.length} configured role skills are in the manually selected skills.`,
    ));
  } else {
    criteria.push(excludedCriterion("Selected skills", 20, "No manual skills were supplied; this signal is excluded."));
  }

  if (resume) {
    const matching = requiredSkills.filter((skill) =>
      resumeSkills.some((available) => normalize(available) === normalize(skill)),
    );
    criteria.push(scoreCriterion(
      "Resume skills",
      10,
      (matching.length / requiredSkills.length) * 100,
      `${matching.length} of ${requiredSkills.length} configured role skills were detected in the selected resume analysis.`,
    ));
  } else {
    criteria.push(excludedCriterion("Resume skills", 10, "No resume analysis was selected; this signal is excluded."));
  }

  const subjectSignal = studentContext
    ? getAcademicSubjectSignal(career, studentContext.subjectAverages)
    : null;
  if (subjectSignal) {
    criteria.push(scoreCriterion(
      "Relevant subject performance",
      15,
      subjectSignal.averagePercentage,
      `Average recorded score across ${subjectSignal.subjects.length} matching subject(s): ${subjectSignal.averagePercentage}%.`,
    ));
  } else {
    criteria.push(excludedCriterion(
      "Relevant subject performance",
      15,
      studentContext?.performanceRecordCount
        ? "Stored assessments did not include a configured relevant subject for this role; this signal is excluded."
        : "No relevant stored assessment data is available; this signal is excluded.",
    ));
  }

  const educationSignal = getEducationSignal(career, profile, student);
  if (educationSignal) {
    criteria.push(scoreCriterion(
      "Education context",
      5,
      educationSignal.score,
      `${educationSignal.explanation} Demo context only, not a hiring prerequisite.`,
    ));
  } else {
    criteria.push(excludedCriterion("Education context", 5, "No education context was supplied; this signal is excluded."));
  }

  const includedCriteria = criteria.filter((criterion) => criterion.included);
  const availableWeight = includedCriteria.reduce((sum, criterion) => sum + criterion.weight, 0);
  const weightedScore = includedCriteria.reduce(
    (sum, criterion) => sum + criterion.score * criterion.weight,
    0,
  );
  const matchPercentage = availableWeight === 0
    ? 0
    : Math.round(weightedScore / availableWeight);

  const explanations = includedCriteria
    .filter((criterion) => criterion.score >= 50)
    .map((criterion) => criterion.explanation);
  if (explanations.length === 0) {
    explanations.push("This role is included from the available profile signals; review its requirements and roadmap before deciding.");
  }
  const improvements = [];
  if (missingSkills.length > 0) {
    improvements.push(`Build evidence for ${missingSkills.slice(0, 4).join(", ")} through coursework or projects if these skills fit your goals.`);
  }
  if (!subjectSignal && student) {
    improvements.push("No matching stored subject marks were found for this role; add academic records only when they exist.");
  }
  if (!resume) {
    improvements.push("No resume analysis was selected; a resume is optional and was not assumed.");
  }
  if (improvements.length === 0) {
    improvements.push("Choose a roadmap milestone and document a small project or learning outcome.");
  }

  return {
    ...career,
    matchPercentage,
    matchingSkills: matchedSkills,
    missingSkills,
    explanation: explanations,
    improvements,
    criteria,
    availableSignalWeight: includedCriteria.reduce((sum, item) => sum + item.weight, 0),
    academicEvidence: subjectSignal,
    resumeEvidence: resume
      ? { fileName: resume.fileName, createdAt: resume.createdAt }
      : null,
    personalizedRoadmap: career.roadmap.map((step, index) => ({
      ...step,
      sequence: index + 1,
      skillStatus: step.skills.map((skill) => ({
        skill,
        alreadySelected: allSkills.some((available) => normalize(available) === normalize(skill)),
      })),
    })),
  };
}

function buildRecommendations({ profile, studentContext, resume }) {
  const recommendations = getPublicCareers()
    .map((career) => buildRecommendation(career, profile, studentContext, resume))
    .sort((left, right) =>
      right.matchPercentage - left.matchPercentage ||
      left.name.localeCompare(right.name),
    )
    .slice(0, 5);

  return {
    recommendations,
    sources: {
      student: studentContext?.student ?? null,
      performance: studentContext
        ? {
            available: studentContext.performanceRecordCount > 0,
            recordCount: studentContext.performanceRecordCount,
            subjectCount: studentContext.subjectAverages.length,
          }
        : { available: false, recordCount: 0, subjectCount: 0 },
      attendance: studentContext
        ? {
            available: studentContext.attendanceSummary.totalDays > 0,
            ...studentContext.attendanceSummary,
            scoringUsage: "Context only; attendance does not change career match scores.",
          }
        : {
            available: false,
            totalDays: 0,
            attendedDays: 0,
            percentage: null,
            scoringUsage: "No linked student record; attendance was not assumed.",
          },
      resume: resume
        ? {
            available: true,
            id: resume.id,
            fileName: resume.fileName,
            detectedTechnicalSkills: resume.skills.technical,
            detectedSoftSkills: resume.skills.soft,
          }
        : { available: false },
      manualProfile: {
        available: Boolean(
          profile.interests.length ||
          profile.preferredIndustries.length ||
          profile.preferredDomains.length ||
          profile.skills.length ||
          profile.educationLevel ||
          profile.qualification ||
          profile.careerGoal,
        ),
        ...profile,
      },
    },
    scoringDisclosure:
      "Configurable demo rules only. Match percentages are relative to the signals supplied; unavailable signals are excluded, not treated as zero. They are not validated hiring or job-market predictions.",
  };
}

function getCareerContext(studentId, resumeId, ownerUid) {
  const student = studentId ? selectStudent.get(studentId, ownerUid) : null;
  const studentContext = getStudentContext(student);
  const resumeRow = resumeId ? selectResume.get(resumeId, ownerUid) : null;
  return {
    student,
    studentContext,
    resume: getResumeData(resumeRow),
  };
}

function saveRecommendation({ id, ownerUid, studentRecordId, resumeAnalysisId, profile, result, engineMode }) {
  insertRecommendation.run({
    id,
    ownerUid,
    studentRecordId,
    resumeAnalysisId,
    inputJson: JSON.stringify(profile),
    resultJson: JSON.stringify(result),
    engineMode,
  });
}

function getRecommendationHistory(studentId, ownerUid) {
  return selectRecommendationsForStudent.all(studentId, ownerUid).map((row) => ({
    id: row.id,
    studentId: row.studentId,
    resumeAnalysisId: row.resumeAnalysisId,
    analysisMode: row.analysisMode,
    createdAt: row.createdAt,
    result: JSON.parse(row.resultJson),
  }));
}

function getStudentOptionList(ownerUid) {
  return selectStudentOptions.all(ownerUid);
}

module.exports = {
  buildRecommendations,
  getCareerContext,
  getRecommendationHistory,
  getResumeOptions,
  getStudentOptionList,
  saveRecommendation,
};
