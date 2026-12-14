const {
  applicationDefault,
  getApps,
  initializeApp,
} = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

function getAdminAuth() {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const app = getApps().find((candidate) => candidate.name === "[DEFAULT]") ??
    initializeApp({
      credential: applicationDefault(),
      ...(projectId ? { projectId } : {}),
    });

  return getAuth(app);
}

function verifyFirebaseIdToken(token, checkRevoked = true) {
  return getAdminAuth().verifyIdToken(token, checkRevoked);
}

module.exports = { verifyFirebaseIdToken };
