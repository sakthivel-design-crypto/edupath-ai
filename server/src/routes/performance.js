const express = require("express");
const {
  createPerformance,
  deletePerformance,
  getPerformanceById,
  getPerformanceForStudent,
  getPerformanceRecords,
  updatePerformance,
} = require("../controllers/performanceController");

const router = express.Router();

router.post("/", createPerformance);
router.get("/", getPerformanceRecords);
router.get("/student/:studentId", getPerformanceForStudent);
router.get("/:id", getPerformanceById);
router.put("/:id", updatePerformance);
router.delete("/:id", deletePerformance);

module.exports = router;
