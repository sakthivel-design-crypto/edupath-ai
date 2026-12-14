const httpError = require("../middleware/httpError");
const {
  getAnalyticsForStudent,
  getAnalyticsOverview,
} = require("../services/performanceAnalytics");

function getOverview(req, res) {
  res.json(getAnalyticsOverview(req.user.uid));
}

function getStudentAnalytics(req, res) {
  const studentId = req.params.studentId.trim();
  if (!studentId || studentId.length > 50) {
    throw httpError(400, "A valid Student ID is required.");
  }

  const analytics = getAnalyticsForStudent(studentId, req.user.uid);
  if (!analytics) {
    throw httpError(404, "Student not found.");
  }

  res.json(analytics);
}

module.exports = { getOverview, getStudentAnalytics };
