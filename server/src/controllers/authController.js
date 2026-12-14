function getSession(req, res) {
  res.json({ user: req.user });
}

module.exports = { getSession };
