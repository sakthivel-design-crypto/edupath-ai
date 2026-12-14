const express = require("express");
const {
  generate,
  getById,
  list,
  remove,
  updateProgress,
} = require("../controllers/learningPathsController");

const router = express.Router();

router.post("/generate", generate);
router.get("/", list);
router.put("/:id/progress", updateProgress);
router.get("/:id", getById);
router.delete("/:id", remove);

module.exports = router;
