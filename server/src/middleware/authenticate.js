const httpError = require("./httpError");
const { verifyFirebaseIdToken } = require("../services/firebaseAdmin");
const { upsertVerifiedUser } = require("../services/userService");

function createAuthenticate({
  verifyToken = verifyFirebaseIdToken,
  saveUser = upsertVerifiedUser,
} = {}) {
  return async function authenticate(req, res, next) {
    const authorization = req.get("authorization") ?? "";
    const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
    if (!match) {
      throw httpError(401, "A Firebase bearer token is required.");
    }

    let claims;
    try {
      claims = await verifyToken(match[1], true);
    } catch (error) {
      if (typeof error?.code === "string" && error.code.startsWith("auth/")) {
        throw httpError(401, "The Firebase ID token is invalid, expired, or revoked.");
      }
      throw httpError(503, "Identity verification is temporarily unavailable.");
    }

    const user = saveUser(claims);
    req.user = {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      photoUrl: user.photoUrl,
    };
    next();
  };
}

module.exports = { authenticate: createAuthenticate(), createAuthenticate };
