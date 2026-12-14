const express = require("express");
const {
  compareCareers,
  getCareer,
  getCareers,
  getStudentRecommendationHistory,
  recommendCareers,
} = require("../controllers/careersController");

const router = express.Router();

router.post("/recommend", recommendCareers);
router.post("/compare", compareCareers);
router.get("/recommendations/:studentId", getStudentRecommendationHistory);
router.get("/", getCareers);
router.get("/:id", getCareer);

module.exports = router;
