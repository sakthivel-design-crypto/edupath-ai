const express = require("express");
const {
  getOverview,
  getStudentAnalytics,
} = require("../controllers/analyticsController");

const router = express.Router();

router.get("/overview", getOverview);
router.get("/student/:studentId", getStudentAnalytics);

module.exports = router;
