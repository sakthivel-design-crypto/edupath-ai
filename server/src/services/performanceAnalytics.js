const db = require("../database/db");
const { classifyPerformance, rules } = require("../config/performanceRules");

const selectStudents = db.prepare(`
  SELECT
    id,
    student_id AS studentId,
    full_name AS fullName,
    department,
    course,
    academic_year AS academicYear,
    semester
  FROM students
  WHERE owner_uid = ?
  ORDER BY full_name COLLATE NOCASE, student_id COLLATE NOCASE
`);

const selectStudentByPublicId = db.prepare(`
  SELECT
    id,
    student_id AS studentId,
    full_name AS fullName,
    department,
    course,
    academic_year AS academicYear,
    semester
  FROM students
  WHERE student_id = ? AND owner_uid = ?
`);

const selectPerformanceRows = db.prepare(`
  SELECT
    p.id,
    p.student_id AS studentRecordId,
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
  WHERE s.owner_uid = ?
  ORDER BY p.assessment_date, p.id
`);

const selectPerformanceRowsForStudent = db.prepare(`
  SELECT
    p.id,
    p.student_id AS studentRecordId,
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
  WHERE p.student_id = ? AND s.owner_uid = ?
  ORDER BY p.assessment_date, p.id
`);

const selectAttendanceTotals = db.prepare(`
  SELECT
    a.student_id AS studentRecordId,
    COUNT(*) AS totalDays,
    COALESCE(SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END), 0) AS presentDays,
    COALESCE(SUM(CASE WHEN a.status = 'Late' THEN 1 ELSE 0 END), 0) AS lateDays,
    COALESCE(SUM(CASE WHEN a.status = 'Absent' THEN 1 ELSE 0 END), 0) AS absentDays
  FROM attendance_records a
  JOIN students s ON s.id = a.student_id
  WHERE s.owner_uid = ?
  GROUP BY a.student_id
`);

const selectAttendanceTotalsForStudent = db.prepare(`
  SELECT
    a.student_id AS studentRecordId,
    COUNT(*) AS totalDays,
    COALESCE(SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END), 0) AS presentDays,
    COALESCE(SUM(CASE WHEN a.status = 'Late' THEN 1 ELSE 0 END), 0) AS lateDays,
    COALESCE(SUM(CASE WHEN a.status = 'Absent' THEN 1 ELSE 0 END), 0) AS absentDays
  FROM attendance_records a
  JOIN students s ON s.id = a.student_id
  WHERE a.student_id = ? AND s.owner_uid = ?
  GROUP BY a.student_id
`);

function roundToOne(value) {
  return Math.round(value * 10) / 10;
}

function makeAttendanceSummary(row) {
  const totalDays = row?.totalDays ?? 0;
  const presentDays = row?.presentDays ?? 0;
  const lateDays = row?.lateDays ?? 0;
  const absentDays = row?.absentDays ?? 0;
  const attendedDays = presentDays + lateDays;

  return {
    totalDays,
    attendedDays,
    presentDays,
    lateDays,
    absentDays,
    percentage: totalDays === 0
      ? null
      : roundToOne((attendedDays / totalDays) * 100),
  };
}

function groupByStudent(records) {
  const grouped = new Map();
  for (const record of records) {
    if (!grouped.has(record.studentRecordId)) {
      grouped.set(record.studentRecordId, []);
    }
    grouped.get(record.studentRecordId).push(record);
  }
  return grouped;
}

function getSubjectAverages(records) {
  const subjects = new Map();
  for (const record of records) {
    const key = record.subject.trim().toLocaleLowerCase();
    const current = subjects.get(key) ?? {
      subject: record.subject,
      sum: 0,
      count: 0,
    };
    current.sum += record.scorePercentage;
    current.count += 1;
    subjects.set(key, current);
  }

  return [...subjects.values()]
    .map(({ subject, sum, count }) => ({
      subject,
      averagePercentage: roundToOne(sum / count),
      assessmentCount: count,
    }))
    .sort((left, right) => right.averagePercentage - left.averagePercentage);
}

function getSemesterTrends(records) {
  const semesters = new Map();
  for (const record of records) {
    const key = `${record.academicYear}:${record.semester}`;
    const current = semesters.get(key) ?? {
      academicYear: record.academicYear,
      semester: record.semester,
      sum: 0,
      count: 0,
    };
    current.sum += record.scorePercentage;
    current.count += 1;
    semesters.set(key, current);
  }

  return [...semesters.values()]
    .map(({ academicYear, semester, sum, count }) => ({
      academicYear,
      semester,
      label: `${academicYear} · Semester ${semester}`,
      averagePercentage: roundToOne(sum / count),
      assessmentCount: count,
    }))
    .sort((left, right) => {
      const yearDifference =
        Number(left.academicYear.slice(0, 4)) -
        Number(right.academicYear.slice(0, 4));
      return yearDifference || left.semester - right.semester;
    });
}

function getPredictionAndInsights(records, attendanceSummary) {
  if (records.length === 0) {
    return {
      averageScore: null,
      prediction: null,
      strengths: [],
      weaknesses: [],
      recommendations: [
        "Record an assessment to generate a demo performance prediction.",
      ],
    };
  }

  const averageScore = roundToOne(
    records.reduce((sum, record) => sum + record.scorePercentage, 0) /
      records.length,
  );
  const subjectAverages = getSubjectAverages(records);
  const result = classifyPerformance(
    averageScore,
    attendanceSummary.percentage,
  );
  const strengths = subjectAverages
    .filter((subject) => subject.averagePercentage >= rules.gradeB)
    .map((subject) => ({
      subject: subject.subject,
      averagePercentage: subject.averagePercentage,
    }));
  const weaknesses = subjectAverages
    .filter((subject) => subject.averagePercentage < rules.gradeC)
    .map((subject) => ({
      subject: subject.subject,
      averagePercentage: subject.averagePercentage,
    }));
  const recommendations = [];

  if (
    attendanceSummary.percentage !== null &&
    attendanceSummary.percentage < rules.attendanceTarget
  ) {
    recommendations.push(
      `Review attendance support: the recorded rate is ${attendanceSummary.percentage}%, below the demo target of ${rules.attendanceTarget}%.`,
    );
  }
  if (weaknesses.length > 0) {
    const weakest = [...weaknesses].sort(
      (left, right) => left.averagePercentage - right.averagePercentage,
    )[0];
    recommendations.push(
      `Prioritize review in ${weakest.subject}, currently averaging ${weakest.averagePercentage}%.`,
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      "Continue the current study routine and review the next recorded assessment for changes.",
    );
  }

  return {
    averageScore,
    prediction: result,
    strengths,
    weaknesses,
    recommendations,
  };
}

function getStudentAnalysis(student, records, attendanceRow) {
  const attendanceSummary = makeAttendanceSummary(attendanceRow);
  const insights = getPredictionAndInsights(records, attendanceSummary);

  return {
    student,
    assessmentCount: records.length,
    averageScore: insights.averageScore,
    attendanceSummary,
    prediction: insights.prediction,
    academicHistory: [...records].reverse(),
    subjectAverages: getSubjectAverages(records),
    semesterTrends: getSemesterTrends(records),
    strengths: insights.strengths,
    weaknesses: insights.weaknesses,
    recommendations: insights.recommendations,
    recommendationLabel: "Demo-generated recommendations",
  };
}

function buildAnalyticsOverview(students, records, attendanceRows) {
  const recordsByStudent = groupByStudent(records);
  const attendanceByStudent = new Map(
    attendanceRows.map((row) => [row.studentRecordId, row]),
  );
  const analyzed = students
    .filter((student) => recordsByStudent.has(student.id))
    .map((student) =>
      getStudentAnalysis(
        student,
        recordsByStudent.get(student.id),
        attendanceByStudent.get(student.id),
      ),
    );
  const allRecordScore = records.length === 0
    ? null
    : roundToOne(
        records.reduce((sum, record) => sum + record.scorePercentage, 0) /
          records.length,
      );
  const analyzedStudentIds = new Set(analyzed.map((entry) => entry.student.id));
  const attendanceTotals = attendanceRows.reduce(
    (totals, row) => {
      if (!analyzedStudentIds.has(row.studentRecordId)) return totals;
      totals.totalDays += row.totalDays;
      totals.attendedDays += row.presentDays + row.lateDays;
      return totals;
    },
    { totalDays: 0, attendedDays: 0 },
  );
  const comparedStudents = analyzed.filter(
    (entry) => entry.semesterTrends.length >= 2,
  );
  const improvingStudents = comparedStudents.filter((entry) => {
    const semesters = entry.semesterTrends;
    return semesters[semesters.length - 1].averagePercentage >
      semesters[semesters.length - 2].averagePercentage;
  }).length;
  const classifications = [
    "Excellent Performance",
    "Good Performance",
    "Average Performance",
    "Needs Improvement",
    "At Academic Risk",
  ];
  const distribution = classifications.map((classification) => ({
    classification,
    count: analyzed.filter(
      (entry) => entry.prediction.classification === classification,
    ).length,
  }));
  const semesterTrends = getSemesterTrends(records);
  const subjectAverages = getSubjectAverages(records);
  const attendanceVsPerformance = analyzed
    .filter((entry) => entry.attendanceSummary.percentage !== null)
    .map((entry) => ({
      studentId: entry.student.studentId,
      fullName: entry.student.fullName,
      attendancePercentage: entry.attendanceSummary.percentage,
      averageScore: entry.averageScore,
      classification: entry.prediction.classification,
    }));
  const topPerformers = [...analyzed]
    .sort((left, right) => right.averageScore - left.averageScore)
    .slice(0, 5)
    .map((entry) => ({
      studentId: entry.student.studentId,
      fullName: entry.student.fullName,
      department: entry.student.department,
      averageScore: entry.averageScore,
      classification: entry.prediction.classification,
    }));
  const studentsNeedingSupport = analyzed
    .filter((entry) =>
      entry.prediction.classification === "Needs Improvement" ||
      entry.prediction.classification === "At Academic Risk",
    )
    .sort((left, right) => {
      const leftRisk = left.prediction.classification === "At Academic Risk" ? 0 : 1;
      const rightRisk = right.prediction.classification === "At Academic Risk" ? 0 : 1;
      return leftRisk - rightRisk || left.averageScore - right.averageScore;
    })
    .slice(0, 8)
    .map((entry) => ({
      studentId: entry.student.studentId,
      fullName: entry.student.fullName,
      department: entry.student.department,
      averageScore: entry.averageScore,
      attendancePercentage: entry.attendanceSummary.percentage,
      classification: entry.prediction.classification,
      factors: entry.prediction.factors,
    }));

  return {
    summary: {
      totalStudentsAnalyzed: analyzed.length,
      assessmentCount: records.length,
      averageAcademicScore: allRecordScore,
      attendancePercentage: attendanceTotals.totalDays === 0
        ? null
        : roundToOne(
            (attendanceTotals.attendedDays / attendanceTotals.totalDays) * 100,
          ),
      studentsAtAcademicRisk: distribution.find(
        (entry) => entry.classification === "At Academic Risk",
      ).count,
      excellentPerformers: distribution.find(
        (entry) => entry.classification === "Excellent Performance",
      ).count,
      performanceImprovementRate: comparedStudents.length === 0
        ? null
        : roundToOne((improvingStudents / comparedStudents.length) * 100),
      studentsComparedForImprovement: comparedStudents.length,
      attendanceDaysAnalyzed: attendanceTotals.totalDays,
    },
    students: students.map(({ id, studentId, fullName, department, course }) => ({
      id,
      studentId,
      fullName,
      department,
      course,
      assessmentCount: recordsByStudent.get(id)?.length ?? 0,
    })),
    semesterTrends,
    subjectAverages,
    distribution,
    attendanceVsPerformance,
    topPerformers,
    studentsNeedingSupport,
    predictionRules: {
      gradeMinimums: {
        excellent: rules.gradeA,
        good: rules.gradeB,
        average: rules.gradeC,
        atRiskScoreBelow: rules.gradeD,
      },
      riskAttendanceBelow: rules.riskAttendanceMinimum,
      attendanceTarget: rules.attendanceTarget,
      excellentAttendanceMinimum: rules.excellentAttendanceMinimum,
      lateCountsAsAttended: true,
      disclaimer:
        "Rule-based demo only; not a scientifically validated AI prediction model.",
    },
    recommendationLabel: "Demo-generated recommendations based on stored marks and attendance.",
  };
}

function getAnalyticsOverview(ownerUid) {
  const students = selectStudents.all(ownerUid);
  const records = selectPerformanceRows.all(ownerUid);
  const attendance = selectAttendanceTotals.all(ownerUid);
  return buildAnalyticsOverview(students, records, attendance);
}

function getAnalyticsForStudent(studentId, ownerUid) {
  const student = selectStudentByPublicId.get(studentId, ownerUid);
  if (!student) return null;

  const records = selectPerformanceRowsForStudent.all(student.id, ownerUid);
  const attendance = selectAttendanceTotalsForStudent.get(student.id, ownerUid);
  return getStudentAnalysis(student, records, attendance);
}

module.exports = {
  buildAnalyticsOverview,
  getAnalyticsForStudent,
  getAnalyticsOverview,
  getStudentAnalysis,
  selectPerformanceRows,
  selectPerformanceRowsForStudent,
  selectStudentByPublicId,
};
