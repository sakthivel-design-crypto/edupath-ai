const db = require("../database/db");

const upsertUserStatement = db.prepare(`
  INSERT INTO app_users (uid, email, display_name, photo_url)
  VALUES (@uid, @email, @displayName, @photoUrl)
  ON CONFLICT (uid) DO UPDATE SET
    email = excluded.email,
    display_name = excluded.display_name,
    photo_url = excluded.photo_url,
    updated_at = CURRENT_TIMESTAMP
  WHERE app_users.email IS NOT excluded.email
     OR app_users.display_name IS NOT excluded.display_name
     OR app_users.photo_url IS NOT excluded.photo_url
`);

const selectUserByUid = db.prepare(`
  SELECT
    uid,
    email,
    display_name AS displayName,
    photo_url AS photoUrl,
    created_at AS createdAt
  FROM app_users
  WHERE uid = ?
`);

function claimText(value, maximumLength) {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, maximumLength)
    : null;
}

function getPhotoUrl(value) {
  const candidate = claimText(value, 2048);
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function upsertVerifiedUser(claims) {
  const uid = claimText(claims.uid, 128);
  if (!uid) {
    const error = new Error("Verified Firebase token did not contain a valid user ID.");
    error.status = 401;
    throw error;
  }

  upsertUserStatement.run({
    uid,
    email: claimText(claims.email, 254),
    displayName: claimText(claims.name, 120),
    photoUrl: getPhotoUrl(claims.picture),
  });

  return selectUserByUid.get(uid);
}

module.exports = { upsertVerifiedUser };
