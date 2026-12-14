const express = require("express");
const {
  createStudent,
  deleteStudent,
  getStudentById,
  getStudents,
  recordAttendance,
  updateStudent,
} = require("../controllers/studentsController");

const router = express.Router();

router.post("/", createStudent);
router.get("/", getStudents);
router.post("/:id/attendance", recordAttendance);
router.get("/:id", getStudentById);
router.put("/:id", updateStudent);
router.delete("/:id", deleteStudent);

module.exports = router;
