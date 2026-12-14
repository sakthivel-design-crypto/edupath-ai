const express = require("express");
const {
  createAdmission,
  getAdmissions,
  getAdmissionById,
} = require("../controllers/admissionsController");

const router = express.Router();

router.post("/", createAdmission);
router.get("/", getAdmissions);
router.get("/:id", getAdmissionById);

module.exports = router;
