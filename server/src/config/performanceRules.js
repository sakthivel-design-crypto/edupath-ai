function readNumber(name, fallback, minimum, maximum) {
  const raw = process.env[name];
  const value = raw === undefined ? fallback : Number(raw);

  if (!Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be a number from ${minimum} to ${maximum}.`);
  }

  return value;
}

const gradingRules = {
  internalMaximum: readNumber("PERFORMANCE_DEMO_INTERNAL_MAX", 25, 1, 1000),
  assignmentMaximum: readNumber("PERFORMANCE_DEMO_ASSIGNMENT_MAX", 25, 1, 1000),
  examinationMaximum: readNumber("PERFORMANCE_DEMO_EXAM_MAX", 50, 1, 1000),
  gradeA: readNumber("PERFORMANCE_DEMO_GRADE_A_MIN", 85, 0, 100),
  gradeB: readNumber("PERFORMANCE_DEMO_GRADE_B_MIN", 70, 0, 100),
  gradeC: readNumber("PERFORMANCE_DEMO_GRADE_C_MIN", 50, 0, 100),
  gradeD: readNumber("PERFORMANCE_DEMO_GRADE_D_MIN", 40, 0, 100),
};

if (
  gradingRules.gradeA <= gradingRules.gradeB ||
  gradingRules.gradeB <= gradingRules.gradeC ||
  gradingRules.gradeC <= gradingRules.gradeD
) {
  throw new Error("Demo grade thresholds must be strictly descending from A to D.");
}

const predictionRules = {
  riskAttendanceMinimum: readNumber(
    "PERFORMANCE_DEMO_RISK_ATTENDANCE_MIN",
    60,
    0,
    100,
  ),
  attendanceTarget: readNumber(
    "PERFORMANCE_DEMO_ATTENDANCE_TARGET",
    75,
    0,
    100,
  ),
  excellentAttendanceMinimum: readNumber(
    "PERFORMANCE_DEMO_EXCELLENT_ATTENDANCE_MIN",
    85,
    0,
    100,
  ),
};

if (
  predictionRules.riskAttendanceMinimum >= predictionRules.attendanceTarget ||
  predictionRules.attendanceTarget > predictionRules.excellentAttendanceMinimum
) {
  throw new Error(
    "Demo attendance thresholds must be ordered from risk to target to excellent.",
  );
}

const rules = {
  ...gradingRules,
  totalMaximum:
    gradingRules.internalMaximum +
    gradingRules.assignmentMaximum +
    gradingRules.examinationMaximum,
  ...predictionRules,
  isDemo: true,
};

function roundToOne(value) {
  return Math.round(value * 10) / 10;
}

function getGrade(scorePercentage) {
  if (scorePercentage >= rules.gradeA) return "A";
  if (scorePercentage >= rules.gradeB) return "B";
  if (scorePercentage >= rules.gradeC) return "C";
  if (scorePercentage >= rules.gradeD) return "D";
  return "F";
}

function classifyPerformance(averageScore, attendancePercentage) {
  if (averageScore === null) {
    return {
      classification: null,
      factors: ["No academic assessments are recorded for this student."],
    };
  }

  const score = roundToOne(averageScore);
  const factors = [`Average academic score: ${score}%.`];

  if (attendancePercentage === null) {
    factors.push("No attendance records are available; classification uses marks only.");
  } else {
    factors.push(`Attendance across recorded days: ${attendancePercentage}%.`);
  }

  let classification;
  const scoreAtRisk = score < rules.gradeD;
  const attendanceAtRisk =
    attendancePercentage !== null &&
    attendancePercentage < rules.riskAttendanceMinimum;

  if (scoreAtRisk || attendanceAtRisk) {
    classification = "At Academic Risk";
    if (scoreAtRisk) {
      factors.push(`Score is below the demo risk threshold of ${rules.gradeD}%.`);
    }
    if (attendanceAtRisk) {
      factors.push(
        `Attendance is below the demo risk threshold of ${rules.riskAttendanceMinimum}%.`,
      );
    }
  } else if (
    attendancePercentage !== null &&
    attendancePercentage < rules.attendanceTarget
  ) {
    classification = "Needs Improvement";
    factors.push(
      `Attendance is below the demo target of ${rules.attendanceTarget}%.`,
    );
  } else if (
    score >= rules.gradeA &&
    (attendancePercentage === null ||
      attendancePercentage >= rules.excellentAttendanceMinimum)
  ) {
    classification = "Excellent Performance";
    factors.push(`Score meets the demo excellent threshold of ${rules.gradeA}%.`);
  } else if (score >= rules.gradeB) {
    classification = "Good Performance";
    factors.push(`Score meets the demo good threshold of ${rules.gradeB}%.`);
  } else if (score >= rules.gradeC) {
    classification = "Average Performance";
    factors.push(`Score meets the demo average threshold of ${rules.gradeC}%.`);
  } else {
    classification = "Needs Improvement";
    factors.push(`Score is below the demo average threshold of ${rules.gradeC}%.`);
  }

  return { classification, factors };
}

function getPublicRules() {
  return {
    type: "demo",
    totalMaximum: rules.totalMaximum,
    componentMaximums: {
      internalAssessment: rules.internalMaximum,
      assignment: rules.assignmentMaximum,
      examination: rules.examinationMaximum,
    },
    gradeMinimums: {
      A: rules.gradeA,
      B: rules.gradeB,
      C: rules.gradeC,
      D: rules.gradeD,
    },
    prediction: {
      riskScoreBelow: rules.gradeD,
      riskAttendanceBelow: rules.riskAttendanceMinimum,
      attendanceTarget: rules.attendanceTarget,
      excellentAttendanceMinimum: rules.excellentAttendanceMinimum,
    },
    disclaimer:
      "Demo grading and prediction rules only. They are not institutional grading criteria and are not a scientifically validated prediction model.",
  };
}

module.exports = {
  classifyPerformance,
  getGrade,
  getPublicRules,
  rules,
};
