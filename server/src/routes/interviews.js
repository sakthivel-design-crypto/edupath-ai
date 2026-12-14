const express = require("express");
const {
  complete,
  generate,
  getById,
  list,
  remove,
  submitAnswer,
} = require("../controllers/interviewsController");

const router = express.Router();

router.post("/generate", generate);
router.get("/", list);
router.post("/:id/answers", submitAnswer);
router.post("/:id/complete", complete);
router.get("/:id", getById);
router.delete("/:id", remove);

module.exports = router;
