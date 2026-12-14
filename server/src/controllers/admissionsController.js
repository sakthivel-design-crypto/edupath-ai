const db = require("../database/db");
const httpError = require("../middleware/httpError");
const {
  checkEligibility,
  getEligibilityCriteria,
} = require("../config/admissionEligibility");

const enquiryProjection = `
  SELECT
    id,
    student_name AS studentName,
    grade_percentage AS gradePercentage,
    previous_qualification AS previousQualification,
    preferred_course AS preferredCourse,
    preferred_department AS preferredDepartment,
    academic_year AS academicYear,
    eligibility_status AS eligibilityStatus,
    eligibility_reason AS eligibilityReason,
    created_at AS createdAt
  FROM admission_enquiries
`;

const insertEnquiry = db.prepare(`
  INSERT INTO admission_enquiries (
    owner_uid,
    student_name,
    email,
    phone_number,
    date_of_birth,
    grade_percentage,
    previous_qualification,
    preferred_course,
    preferred_department,
    academic_year,
    eligibility_status,
    eligibility_reason,
    eligibility_threshold
  ) VALUES (
    @ownerUid,
    @studentName,
    @email,
    @phoneNumber,
    @dateOfBirth,
    @gradePercentage,
    @previousQualification,
    @preferredCourse,
    @preferredDepartment,
    @academicYear,
    @eligibilityStatus,
    @eligibilityReason,
    @eligibilityThreshold
  )
`);

const selectAllEnquiries = db.prepare(
  `${enquiryProjection} WHERE owner_uid = ? ORDER BY created_at DESC, id DESC`,
);
const selectEnquiryById = db.prepare(
  `${enquiryProjection} WHERE id = ? AND owner_uid = ?`,
);

const stringFields = [
  ["studentName", "Student Name", 100],
  ["email", "Email", 254],
  ["phoneNumber", "Phone Number", 30],
  ["dateOfBirth", "Date of Birth", 10],
  ["previousQualification", "Previous Qualification", 120],
  ["preferredCourse", "Preferred Course", 120],
  ["preferredDepartment", "Preferred Department", 120],
  ["academicYear", "Academic Year", 9],
];

function validateAdmission(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Admission enquiry validation failed.", [
      { field: "form", message: "A JSON object is required." },
    ]);
  }

  const values = {};
  const details = [];

  for (const [field, label, maxLength] of stringFields) {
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

    values[field] = value;
  }

  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email)) {
    details.push({ field: "email", message: "Enter a valid email address." });
  } else if (values.email) {
    values.email = values.email.toLowerCase();
  }

  if (values.phoneNumber) {
    const digits = values.phoneNumber.replace(/\D/g, "");
    if (
      !/^\+?[\d\s().-]+$/.test(values.phoneNumber) ||
      digits.length < 7 ||
      digits.length > 15
    ) {
      details.push({
        field: "phoneNumber",
        message: "Enter a valid phone number containing 7 to 15 digits.",
      });
    }
  }

  if (values.dateOfBirth) {
    const date = new Date(`${values.dateOfBirth}T00:00:00.000Z`);
    const isValidDate =
      /^\d{4}-\d{2}-\d{2}$/.test(values.dateOfBirth) &&
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === values.dateOfBirth;

    if (!isValidDate) {
      details.push({
        field: "dateOfBirth",
        message: "Enter a valid date of birth.",
      });
    } else if (values.dateOfBirth > new Date().toISOString().slice(0, 10)) {
      details.push({
        field: "dateOfBirth",
        message: "Date of birth cannot be in the future.",
      });
    }
  }

  const rawPercentage = body.gradePercentage;
  const gradePercentage =
    typeof rawPercentage === "number" ||
    (typeof rawPercentage === "string" && rawPercentage.trim() !== "")
      ? Number(rawPercentage)
      : Number.NaN;

  if (!Number.isFinite(gradePercentage)) {
    details.push({
      field: "gradePercentage",
      message: "12th Grade Percentage is required and must be a number.",
    });
  } else if (gradePercentage < 0 || gradePercentage > 100) {
    details.push({
      field: "gradePercentage",
      message: "12th Grade Percentage must be between 0 and 100.",
    });
  }

  if (
    values.academicYear &&
    !/^\d{4}-\d{4}$/.test(values.academicYear)
  ) {
    details.push({
      field: "academicYear",
      message: "Academic Year must use the format YYYY-YYYY.",
    });
  } else if (values.academicYear) {
    const [startYear, endYear] = values.academicYear.split("-").map(Number);
    if (endYear !== startYear + 1) {
      details.push({
        field: "academicYear",
        message: "Academic Year must cover two consecutive years.",
      });
    }
  }

  if (details.length > 0) {
    throw httpError(400, "Admission enquiry validation failed.", details);
  }

  return { ...values, gradePercentage };
}

function createAdmission(req, res) {
  const admission = validateAdmission(req.body);
  const eligibility = checkEligibility(admission.gradePercentage);
  const result = insertEnquiry.run({
    ...admission,
    ownerUid: req.user.uid,
    eligibilityStatus: eligibility.status,
    eligibilityReason: eligibility.reason,
    eligibilityThreshold: eligibility.threshold,
  });
  const enquiry = selectEnquiryById.get(result.lastInsertRowid, req.user.uid);

  res.status(201).json({
    enquiry,
    eligibilityCriteria: getEligibilityCriteria(),
  });
}

function getAdmissions(req, res) {
  res.json({
    enquiries: selectAllEnquiries.all(req.user.uid),
    eligibilityCriteria: getEligibilityCriteria(),
  });
}

function getAdmissionById(req, res) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw httpError(400, "Admission enquiry ID must be a positive integer.");
  }

  const enquiry = selectEnquiryById.get(id, req.user.uid);
  if (!enquiry) {
    throw httpError(404, "Admission enquiry not found.");
  }

  res.json({
    enquiry,
    eligibilityCriteria: getEligibilityCriteria(),
  });
}

module.exports = { createAdmission, getAdmissions, getAdmissionById };
