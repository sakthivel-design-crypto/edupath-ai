const db = require("../database/db");
const httpError = require("../middleware/httpError");

const genders = new Set([
  "Female",
  "Male",
  "Non-binary",
  "Other",
  "Prefer not to say",
]);
const attendanceStatuses = new Set(["Present", "Absent", "Late"]);

const studentProjection = `
  SELECT
    s.id,
    s.student_id AS studentId,
    s.full_name AS fullName,
    s.department,
    s.course,
    s.academic_year AS academicYear,
    s.semester,
    s.status,
    COUNT(a.id) AS attendanceDays,
    COALESCE(
      SUM(CASE WHEN a.status IN ('Present', 'Late') THEN 1 ELSE 0 END),
      0
    ) AS attendedDays,
    CASE
      WHEN COUNT(a.id) = 0 THEN NULL
      ELSE ROUND(
        100.0 * SUM(CASE WHEN a.status IN ('Present', 'Late') THEN 1 ELSE 0 END)
        / COUNT(a.id),
        1
      )
    END AS attendancePercentage
  FROM students s
  LEFT JOIN attendance_records a ON a.student_id = s.id
`;

const selectStudents = db.prepare(`
  ${studentProjection}
  WHERE s.owner_uid = ?
  GROUP BY s.id
  ORDER BY s.full_name COLLATE NOCASE, s.student_id COLLATE NOCASE
`);
const selectStudentListById = db.prepare(`
  ${studentProjection}
  WHERE s.id = ? AND s.owner_uid = ?
  GROUP BY s.id
`);

const selectStudentById = db.prepare(`
  SELECT
    id,
    student_id AS studentId,
    full_name AS fullName,
    email,
    phone_number AS phoneNumber,
    date_of_birth AS dateOfBirth,
    gender,
    department,
    course,
    academic_year AS academicYear,
    semester,
    enrollment_date AS enrollmentDate,
    status,
    created_at AS createdAt,
    updated_at AS updatedAt
  FROM students
  WHERE id = ? AND owner_uid = ?
`);

const selectStudentIdExists = db.prepare(
  "SELECT id FROM students WHERE student_id = ? AND owner_uid = ?",
);

const insertStudent = db.prepare(`
  INSERT INTO students (
    owner_uid,
    student_id,
    full_name,
    email,
    phone_number,
    date_of_birth,
    gender,
    department,
    course,
    academic_year,
    semester,
    enrollment_date,
    status
  ) VALUES (
    @ownerUid,
    @studentId,
    @fullName,
    @email,
    @phoneNumber,
    @dateOfBirth,
    @gender,
    @department,
    @course,
    @academicYear,
    @semester,
    @enrollmentDate,
    @status
  )
`);

const updateStudentStatement = db.prepare(`
  UPDATE students
  SET
    student_id = @studentId,
    full_name = @fullName,
    email = @email,
    phone_number = @phoneNumber,
    date_of_birth = @dateOfBirth,
    gender = @gender,
    department = @department,
    course = @course,
    academic_year = @academicYear,
    semester = @semester,
    enrollment_date = @enrollmentDate,
    status = @status,
    updated_at = CURRENT_TIMESTAMP
  WHERE id = @id AND owner_uid = @ownerUid
`);

const deleteStudentStatement = db.prepare(
  "DELETE FROM students WHERE id = ? AND owner_uid = ?",
);
const selectStudentSummary = db.prepare(`
  SELECT
    COUNT(*) AS totalStudents,
    COUNT(DISTINCT department) AS departmentCount,
    COUNT(DISTINCT CASE WHEN status = 'active' THEN id END) AS activeStudents
  FROM students
  WHERE owner_uid = ?
`);
const selectOverallAttendance = db.prepare(`
  SELECT
    COUNT(a.id) AS totalDays,
    COALESCE(SUM(CASE WHEN a.status IN ('Present', 'Late') THEN 1 ELSE 0 END), 0) AS attendedDays
  FROM attendance_records a
  JOIN students s ON s.id = a.student_id
  WHERE s.owner_uid = ?
`);
const selectAttendanceTotals = db.prepare(`
  SELECT
    COUNT(*) AS totalDays,
    COALESCE(SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END), 0) AS presentDays,
    COALESCE(SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END), 0) AS lateDays,
    COALESCE(SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END), 0) AS absentDays
  FROM attendance_records
  WHERE student_id = ?
`);
const selectAttendanceRecords = db.prepare(`
  SELECT
    id,
    attendance_date AS date,
    status,
    created_at AS createdAt,
    updated_at AS updatedAt
  FROM attendance_records
  WHERE student_id = ?
  ORDER BY attendance_date DESC, id DESC
`);
const selectAttendanceForDate = db.prepare(`
  SELECT
    id,
    attendance_date AS date,
    status,
    created_at AS createdAt,
    updated_at AS updatedAt
  FROM attendance_records
  WHERE student_id = ? AND attendance_date = ?
`);
const upsertAttendance = db.prepare(`
  INSERT INTO attendance_records (student_id, attendance_date, status)
  VALUES (?, ?, ?)
  ON CONFLICT (student_id, attendance_date)
  DO UPDATE SET status = excluded.status, updated_at = CURRENT_TIMESTAMP
`);

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsedDate.getTime()) &&
    parsedDate.toISOString().slice(0, 10) === value
  );
}

function validateStudent(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Student validation failed.", [
      { field: "form", message: "A JSON object is required." },
    ]);
  }

  const labelsAndLimits = [
    ["studentId", "Student ID", 50],
    ["fullName", "Full Name", 120],
    ["email", "Email", 254],
    ["phoneNumber", "Phone Number", 30],
    ["dateOfBirth", "Date of Birth", 10],
    ["gender", "Gender", 30],
    ["department", "Department", 120],
    ["course", "Course", 120],
    ["academicYear", "Academic Year", 9],
    ["enrollmentDate", "Enrollment Date", 10],
  ];
  const student = {};
  const details = [];

  for (const [field, label, maxLength] of labelsAndLimits) {
    const rawValue = body[field];
    if (typeof rawValue !== "string" || rawValue.trim() === "") {
      details.push({ field, message: `${label} is required.` });
      continue;
    }

    const value = rawValue.trim();
    if (value.length > maxLength) {
      details.push({
        field,
        message: `${label} must be ${maxLength} characters or fewer.`,
      });
      continue;
    }

    student[field] = value;
  }

  if (student.studentId && /[\u0000-\u001f\u007f]/.test(student.studentId)) {
    details.push({ field: "studentId", message: "Student ID contains invalid characters." });
  }

  if (student.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(student.email)) {
    details.push({ field: "email", message: "Enter a valid email address." });
  } else if (student.email) {
    student.email = student.email.toLowerCase();
  }

  if (student.phoneNumber) {
    const digits = student.phoneNumber.replace(/\D/g, "");
    if (
      !/^\+?[\d\s().-]+$/.test(student.phoneNumber) ||
      digits.length < 7 ||
      digits.length > 15
    ) {
      details.push({
        field: "phoneNumber",
        message: "Enter a valid phone number containing 7 to 15 digits.",
      });
    }
  }

  if (student.dateOfBirth) {
    if (!isValidDate(student.dateOfBirth)) {
      details.push({ field: "dateOfBirth", message: "Enter a valid date of birth." });
    } else if (student.dateOfBirth > new Date().toISOString().slice(0, 10)) {
      details.push({
        field: "dateOfBirth",
        message: "Date of birth cannot be in the future.",
      });
    }
  }

  if (student.gender && !genders.has(student.gender)) {
    details.push({ field: "gender", message: "Select a valid gender option." });
  }

  if (
    student.academicYear &&
    !/^\d{4}-\d{4}$/.test(student.academicYear)
  ) {
    details.push({
      field: "academicYear",
      message: "Academic Year must use the format YYYY-YYYY.",
    });
  } else if (student.academicYear) {
    const [startYear, endYear] = student.academicYear.split("-").map(Number);
    if (endYear !== startYear + 1) {
      details.push({
        field: "academicYear",
        message: "Academic Year must cover two consecutive years.",
      });
    }
  }

  const semester =
    typeof body.semester === "number"
      ? body.semester
      : typeof body.semester === "string" && /^\d+$/.test(body.semester.trim())
        ? Number(body.semester)
        : Number.NaN;
  if (!Number.isInteger(semester) || semester < 1 || semester > 12) {
    details.push({
      field: "semester",
      message: "Semester must be a whole number from 1 to 12.",
    });
  }
  student.semester = semester;

  if (student.enrollmentDate && !isValidDate(student.enrollmentDate)) {
    details.push({
      field: "enrollmentDate",
      message: "Enter a valid enrollment date.",
    });
  }

  const status = body.status === undefined ? "active" : body.status;
  if (status !== "active" && status !== "inactive") {
    details.push({ field: "status", message: "Status must be active or inactive." });
  }
  student.status = status;

  if (details.length > 0) {
    throw httpError(400, "Student validation failed.", details);
  }

  return student;
}

function parseStudentId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw httpError(400, "Student record ID must be a positive integer.");
  }
  return id;
}

function getAttendanceSummary(studentRecordId) {
  const totals = selectAttendanceTotals.get(studentRecordId);
  const attendedDays = totals.presentDays + totals.lateDays;

  return {
    totalDays: totals.totalDays,
    attendedDays,
    presentDays: totals.presentDays,
    lateDays: totals.lateDays,
    absentDays: totals.absentDays,
    percentage: totals.totalDays === 0
      ? null
      : Math.round((attendedDays / totals.totalDays) * 1000) / 10,
  };
}

function getStudentProfile(studentRecordId, ownerUid) {
  const student = selectStudentById.get(studentRecordId, ownerUid);
  if (!student) {
    return null;
  }

  return {
    ...student,
    attendanceSummary: getAttendanceSummary(studentRecordId),
    attendanceRecords: selectAttendanceRecords.all(studentRecordId),
  };
}

function getStudentSummary(ownerUid) {
  const row = selectStudentSummary.get(ownerUid);
  const attendance = selectOverallAttendance.get(ownerUid);

  return {
    totalStudents: row.totalStudents,
    departmentCount: row.departmentCount,
    activeStudents: row.activeStudents,
    attendanceDays: attendance.totalDays,
    averageAttendance: attendance.totalDays === 0
      ? null
      : Math.round((attendance.attendedDays / attendance.totalDays) * 1000) / 10,
  };
}

function ensureStudentIdAvailable(studentId, ownerUid, excludedRecordId) {
  const existing = selectStudentIdExists.get(studentId, ownerUid);
  if (existing && existing.id !== excludedRecordId) {
    throw httpError(409, "A student with this Student ID already exists.");
  }
}

function isStudentIdConstraint(error) {
  return error.code === "SQLITE_CONSTRAINT_UNIQUE" &&
    error.message.includes("students.student_id");
}

function createStudent(req, res) {
  const student = validateStudent(req.body);
  ensureStudentIdAvailable(student.studentId, req.user.uid);

  let result;
  try {
    result = insertStudent.run({ ...student, ownerUid: req.user.uid });
  } catch (error) {
    if (isStudentIdConstraint(error)) {
      throw httpError(409, "This Student ID is unavailable.");
    }
    throw error;
  }

  const created = selectStudentListById.get(result.lastInsertRowid, req.user.uid);
  res.status(201).json({
    student: created,
    summary: getStudentSummary(req.user.uid),
  });
}

function getStudents(req, res) {
  res.json({
    students: selectStudents.all(req.user.uid),
    summary: getStudentSummary(req.user.uid),
  });
}

function getStudentById(req, res) {
  const id = parseStudentId(req.params.id);
  const student = getStudentProfile(id, req.user.uid);
  if (!student) {
    throw httpError(404, "Student not found.");
  }
  res.json({ student });
}

function updateStudent(req, res) {
  const id = parseStudentId(req.params.id);
  if (!selectStudentById.get(id, req.user.uid)) {
    throw httpError(404, "Student not found.");
  }

  const student = validateStudent(req.body);
  ensureStudentIdAvailable(student.studentId, req.user.uid, id);

  try {
    updateStudentStatement.run({ ...student, id, ownerUid: req.user.uid });
  } catch (error) {
    if (isStudentIdConstraint(error)) {
      throw httpError(409, "This Student ID is unavailable.");
    }
    throw error;
  }

  const updated = selectStudentListById.get(id, req.user.uid);
  res.json({
    student: updated,
    summary: getStudentSummary(req.user.uid),
  });
}

function deleteStudent(req, res) {
  const id = parseStudentId(req.params.id);
  const existing = selectStudentById.get(id, req.user.uid);
  if (!existing) {
    throw httpError(404, "Student not found.");
  }

  deleteStudentStatement.run(id, req.user.uid);
  res.json({
    deleted: true,
    studentId: existing.studentId,
    summary: getStudentSummary(req.user.uid),
  });
}

function recordAttendance(req, res) {
  const id = parseStudentId(req.params.id);
  if (!selectStudentById.get(id, req.user.uid)) {
    throw httpError(404, "Student not found.");
  }

  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Attendance validation failed.", [
      { field: "form", message: "A JSON object is required." },
    ]);
  }

  const date = body.date;
  if (!isValidDate(date) || date > new Date().toISOString().slice(0, 10)) {
    throw httpError(400, "Attendance validation failed.", [
      { field: "date", message: "Attendance date must be a valid date and cannot be in the future." },
    ]);
  }

  const status =
    typeof body.status === "string"
      ? [...attendanceStatuses].find(
          (candidate) => candidate.toLowerCase() === body.status.trim().toLowerCase(),
        )
      : undefined;
  if (!status) {
    throw httpError(400, "Attendance validation failed.", [
      { field: "status", message: "Status must be Present, Absent, or Late." },
    ]);
  }

  const existing = selectAttendanceForDate.get(id, date);
  upsertAttendance.run(id, date, status);
  const attendanceRecord = selectAttendanceForDate.get(id, date);

  res.status(existing ? 200 : 201).json({
    attendanceRecord,
    wasUpdated: Boolean(existing),
    attendanceSummary: getAttendanceSummary(id),
  });
}

module.exports = {
  createStudent,
  deleteStudent,
  getStudentById,
  getStudents,
  recordAttendance,
  updateStudent,
};
