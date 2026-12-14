const db = require("../database/db");
const httpError = require("../middleware/httpError");
const {
  getPublicRules,
  getGrade,
  rules,
} = require("../config/performanceRules");
const {
  selectStudentByPublicId,
  selectPerformanceRowsForStudent,
} = require("../services/performanceAnalytics");

const recordProjection = `
  SELECT
    p.id,
    s.student_id AS studentId,
    s.full_name AS fullName,
    s.department,
    s.course,
    p.academic_year AS academicYear,
    p.subject,
    p.semester,
    p.internal_assessment_marks AS internalAssessmentMarks,
    p.internal_max_marks AS internalMaximum,
    p.assignment_marks AS assignmentMarks,
    p.assignment_max_marks AS assignmentMaximum,
    p.examination_marks AS examinationMarks,
    p.examination_max_marks AS examinationMaximum,
    p.total_marks AS totalMarks,
    p.total_possible AS totalPossible,
    p.grade,
    p.assessment_date AS assessmentDate,
    p.created_at AS createdAt,
    p.updated_at AS updatedAt,
    ROUND(100.0 * p.total_marks / p.total_possible, 1) AS scorePercentage
  FROM performance_records p
  JOIN students s ON s.id = p.student_id
`;

const selectAllPerformance = db.prepare(`
  ${recordProjection}
  WHERE s.owner_uid = ?
  ORDER BY p.assessment_date DESC, p.id DESC
`);
const selectPerformanceById = db.prepare(
  `${recordProjection} WHERE p.id = ? AND s.owner_uid = ?`,
);
const insertPerformance = db.prepare(`
  INSERT INTO performance_records (
    student_id,
    academic_year,
    subject,
    semester,
    internal_assessment_marks,
    internal_max_marks,
    assignment_marks,
    assignment_max_marks,
    examination_marks,
    examination_max_marks,
    total_marks,
    total_possible,
    grade,
    assessment_date
  ) VALUES (
    @studentRecordId,
    @academicYear,
    @subject,
    @semester,
    @internalAssessmentMarks,
    @internalMaximum,
    @assignmentMarks,
    @assignmentMaximum,
    @examinationMarks,
    @examinationMaximum,
    @totalMarks,
    @totalPossible,
    @grade,
    @assessmentDate
  )
`);
const updatePerformanceStatement = db.prepare(`
  UPDATE performance_records
  SET
    student_id = @studentRecordId,
    academic_year = @academicYear,
    subject = @subject,
    semester = @semester,
    internal_assessment_marks = @internalAssessmentMarks,
    internal_max_marks = @internalMaximum,
    assignment_marks = @assignmentMarks,
    assignment_max_marks = @assignmentMaximum,
    examination_marks = @examinationMarks,
    examination_max_marks = @examinationMaximum,
    total_marks = @totalMarks,
    total_possible = @totalPossible,
    grade = @grade,
    assessment_date = @assessmentDate,
    updated_at = CURRENT_TIMESTAMP
  WHERE id = @id
    AND student_id IN (SELECT id FROM students WHERE owner_uid = @ownerUid)
`);
const deletePerformanceStatement = db.prepare(
  "DELETE FROM performance_records WHERE id = ? AND student_id IN (SELECT id FROM students WHERE owner_uid = ?)",
);

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function parsePerformanceId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw httpError(400, "Performance record ID must be a positive integer.");
  }
  return id;
}

function validatePerformance(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Performance validation failed.", [
      { field: "form", message: "A JSON object is required." },
    ]);
  }

  const errors = [];
  const studentId =
    typeof body.studentId === "string" ? body.studentId.trim() : "";
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const assessmentDate = body.assessmentDate;

  if (!studentId) {
    errors.push({ field: "studentId", message: "Student ID is required." });
  } else if (studentId.length > 50) {
    errors.push({
      field: "studentId",
      message: "Student ID must be 50 characters or fewer.",
    });
  }

  if (!subject) {
    errors.push({ field: "subject", message: "Subject is required." });
  } else if (subject.length > 120) {
    errors.push({
      field: "subject",
      message: "Subject must be 120 characters or fewer.",
    });
  }

  const semester =
    typeof body.semester === "number"
      ? body.semester
      : typeof body.semester === "string" && /^\d+$/.test(body.semester.trim())
        ? Number(body.semester)
        : Number.NaN;
  if (!Number.isInteger(semester) || semester < 1 || semester > 12) {
    errors.push({
      field: "semester",
      message: "Semester must be a whole number from 1 to 12.",
    });
  }

  const markFields = [
    ["internalAssessmentMarks", "Internal assessment marks", rules.internalMaximum],
    ["assignmentMarks", "Assignment marks", rules.assignmentMaximum],
    ["examinationMarks", "Examination marks", rules.examinationMaximum],
  ];
  const marks = {};

  for (const [field, label, maximum] of markFields) {
    const raw = body[field];
    const value =
      typeof raw === "number" ||
      (typeof raw === "string" && raw.trim() !== "")
        ? Number(raw)
        : Number.NaN;

    if (!Number.isFinite(value)) {
      errors.push({ field, message: `${label} is required and must be numeric.` });
    } else if (value < 0 || value > maximum) {
      errors.push({
        field,
        message: `${label} must be from 0 to ${maximum} under the configured demo rules.`,
      });
    } else {
      marks[field] = Math.round(value * 100) / 100;
    }
  }

  if (!isValidDate(assessmentDate)) {
    errors.push({
      field: "assessmentDate",
      message: "Enter a valid assessment date.",
    });
  } else if (assessmentDate > new Date().toISOString().slice(0, 10)) {
    errors.push({
      field: "assessmentDate",
      message: "Assessment date cannot be in the future.",
    });
  }

  if (errors.length > 0) {
    throw httpError(400, "Performance validation failed.", errors);
  }

  const totalMarks = Math.round(
    (
      marks.internalAssessmentMarks +
      marks.assignmentMarks +
      marks.examinationMarks
    ) * 100,
  ) / 100;
  const scorePercentage = Math.round(
    (totalMarks / rules.totalMaximum) * 1000,
  ) / 10;

  return {
    studentId,
    subject,
    semester,
    ...marks,
    internalMaximum: rules.internalMaximum,
    assignmentMaximum: rules.assignmentMaximum,
    examinationMaximum: rules.examinationMaximum,
    totalMarks,
    totalPossible: rules.totalMaximum,
    scorePercentage,
    grade: getGrade(scorePercentage),
    assessmentDate,
  };
}

function getStudentOrThrow(studentId, ownerUid) {
  const student = selectStudentByPublicId.get(studentId, ownerUid);
  if (!student) {
    throw httpError(404, "Student not found for the supplied Student ID.");
  }
  return student;
}

function getPerformanceByIdOrThrow(id, ownerUid) {
  const record = selectPerformanceById.get(id, ownerUid);
  if (!record) {
    throw httpError(404, "Performance record not found.");
  }
  return record;
}

function insertValues(performance, student) {
  return {
    studentRecordId: student.id,
    academicYear: student.academicYear,
    subject: performance.subject,
    semester: performance.semester,
    internalAssessmentMarks: performance.internalAssessmentMarks,
    internalMaximum: performance.internalMaximum,
    assignmentMarks: performance.assignmentMarks,
    assignmentMaximum: performance.assignmentMaximum,
    examinationMarks: performance.examinationMarks,
    examinationMaximum: performance.examinationMaximum,
    totalMarks: performance.totalMarks,
    totalPossible: performance.totalPossible,
    grade: performance.grade,
    assessmentDate: performance.assessmentDate,
  };
}

function createPerformance(req, res) {
  const performance = validatePerformance(req.body);
  const student = getStudentOrThrow(performance.studentId, req.user.uid);
  const result = insertPerformance.run(insertValues(performance, student));
  res.status(201).json({
    record: selectPerformanceById.get(result.lastInsertRowid, req.user.uid),
    gradingRules: getPublicRules(),
  });
}

function getPerformanceRecords(req, res) {
  res.json({
    records: selectAllPerformance.all(req.user.uid),
    gradingRules: getPublicRules(),
  });
}

function getPerformanceById(req, res) {
  const id = parsePerformanceId(req.params.id);
  res.json({
    record: getPerformanceByIdOrThrow(id, req.user.uid),
    gradingRules: getPublicRules(),
  });
}

function getPerformanceForStudent(req, res) {
  const studentId = req.params.studentId.trim();
  if (!studentId || studentId.length > 50) {
    throw httpError(400, "A valid Student ID is required.");
  }
  const student = getStudentOrThrow(studentId, req.user.uid);

  res.json({
    student: {
      studentId: student.studentId,
      fullName: student.fullName,
    },
    records: selectPerformanceRowsForStudent.all(student.id, req.user.uid),
    gradingRules: getPublicRules(),
  });
}

function updatePerformance(req, res) {
  const id = parsePerformanceId(req.params.id);
  getPerformanceByIdOrThrow(id, req.user.uid);
  const performance = validatePerformance(req.body);
  const student = getStudentOrThrow(performance.studentId, req.user.uid);

  updatePerformanceStatement.run({
    ...insertValues(performance, student),
    id,
    ownerUid: req.user.uid,
  });

  res.json({
    record: selectPerformanceById.get(id, req.user.uid),
    gradingRules: getPublicRules(),
  });
}

function deletePerformance(req, res) {
  const id = parsePerformanceId(req.params.id);
  getPerformanceByIdOrThrow(id, req.user.uid);
  deletePerformanceStatement.run(id, req.user.uid);
  res.json({ deleted: true, id });
}

module.exports = {
  createPerformance,
  deletePerformance,
  getPerformanceById,
  getPerformanceForStudent,
  getPerformanceRecords,
  updatePerformance,
};
