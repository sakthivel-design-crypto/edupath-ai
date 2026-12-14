const express = require("express");
const {
  analyzeResume,
  deleteResume,
  getResumeById,
  getResumes,
} = require("../controllers/resumesController");
const { handleResumeUpload } = require("../middleware/resumeUpload");

const router = express.Router();

router.post("/analyze", handleResumeUpload, analyzeResume);
router.get("/", getResumes);
router.get("/:id", getResumeById);
router.delete("/:id", deleteResume);

module.exports = router;
