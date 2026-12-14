const express = require("express");
const { getSession } = require("../controllers/authController");

const router = express.Router();

router.post("/session", getSession);

module.exports = router;
