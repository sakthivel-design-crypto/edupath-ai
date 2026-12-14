const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");

process.env.DATABASE_PATH = ":memory:";
process.env.CORS_ORIGINS = "http://localhost:5173";

const { createAuthenticate } = require("../src/middleware/authenticate");
const { upsertVerifiedUser } = require("../src/services/userService");
const { createApp } = require("../src/app");
const db = require("../src/database/db");

const tokenClaims = {
  "verified-user-token": {
    uid: "firebase-user-a",
    email: "student-a@example.test",
    name: "Student A",
  },
  "second-user-token": {
    uid: "firebase-user-b",
    email: "student-b@example.test",
    name: "Student B",
  },
};

const app = createApp({
  authenticationMiddleware: createAuthenticate({
    verifyToken: async (token) => {
      if (!tokenClaims[token]) {
        const error = new Error("Invalid token");
        error.code = "auth/invalid-id-token";
        throw error;
      }
      return tokenClaims[token];
    },
    saveUser: upsertVerifiedUser,
  }),
});

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  db.close();
});

async function request(path, { token, method = "GET", body, headers = {} } = {}) {
  const requestHeaders = { ...headers };
  if (token) requestHeaders.Authorization = `Bearer ${token}`;
  if (body !== undefined) requestHeaders["Content-Type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? JSON.parse(text) : null,
    allowOrigin: response.headers.get("access-control-allow-origin"),
  };
}

test("health stays public while private APIs reject missing and invalid tokens", async () => {
  assert.equal((await request("/api/health")).status, 200);
  assert.equal((await request("/api/students")).status, 401);
  assert.equal(
    (await request("/api/students", { token: "invalid-token" })).status,
    401,
  );
});

test("CORS allows the configured local frontend origin and rejects other origins", async () => {
  assert.equal(
    (await request("/api/health", {
      headers: { Origin: "http://localhost:5173" },
    })).allowOrigin,
    "http://localhost:5173",
  );
  assert.equal(
    (await request("/api/health", {
      headers: { Origin: "https://unconfigured.example" },
    })).allowOrigin,
    null,
  );
});

test("production startup requires an explicit CORS origin", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousCorsOrigins = process.env.CORS_ORIGINS;
  process.env.NODE_ENV = "production";
  delete process.env.CORS_ORIGINS;

  try {
    assert.throws(() => createApp(), /CORS_ORIGINS/);
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousCorsOrigins === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = previousCorsOrigins;
  }
});

test("session identity comes from verified claims, not request-body user fields", async () => {
  const response = await request("/api/auth/session", {
    token: "verified-user-token",
    method: "POST",
    body: { uid: "forged-user", email: "forged@example.test" },
  });

  assert.equal(response.status, 200);
  assert.equal(response.body.user.uid, "firebase-user-a");
  assert.equal(response.body.user.email, "student-a@example.test");
});

test("student records and nested attendance are isolated by verified Firebase UID", async () => {
  const created = await request("/api/students", {
    token: "verified-user-token",
    method: "POST",
    body: {
      studentId: "AUTH-TEST-001",
      fullName: "Demo Test Student",
      email: "demo.student@example.test",
      phoneNumber: "+1 555 234 6789",
      dateOfBirth: "2005-04-12",
      gender: "Other",
      department: "Computer Science",
      course: "BSc Computer Science",
      academicYear: "2025-2026",
      semester: 1,
      enrollmentDate: "2025-08-01",
    },
  });

  assert.equal(created.status, 201);
  const studentRecordId = created.body.student.id;
  const ownerList = await request("/api/students", {
    token: "verified-user-token",
  });
  const otherList = await request("/api/students", {
    token: "second-user-token",
  });
  assert.equal(ownerList.body.students.length, 1);
  assert.equal(otherList.body.students.length, 0);

  assert.equal(
    (await request(`/api/students/${studentRecordId}`, {
      token: "second-user-token",
    })).status,
    404,
  );
  assert.equal(
    (await request(`/api/students/${studentRecordId}/attendance`, {
      token: "second-user-token",
      method: "POST",
      body: { date: "2025-09-01", status: "Present" },
    })).status,
    404,
  );
  assert.equal(
    (await request("/api/analytics/overview", {
      token: "second-user-token",
    })).body.summary.totalStudentsAnalyzed,
    0,
  );

  const secondOwnerStudent = await request("/api/students", {
    token: "second-user-token",
    method: "POST",
    body: {
      studentId: "AUTH-TEST-001",
      fullName: "Second Owner Test Student",
      email: "second.student@example.test",
      phoneNumber: "+1 555 345 7890",
      dateOfBirth: "2005-04-12",
      gender: "Other",
      department: "Computer Science",
      course: "BSc Computer Science",
      academicYear: "2025-2026",
      semester: 1,
      enrollmentDate: "2025-08-01",
    },
  });
  assert.equal(secondOwnerStudent.status, 201);
  assert.equal(
    (await request("/api/students", {
      token: "second-user-token",
    })).body.students.length,
    1,
  );
});

test("module catalog selectors and histories only expose the current user's records", async () => {
  const [admissions, performance, resumes, careers, learningPaths, interviews] =
    await Promise.all([
      request("/api/admissions", { token: "second-user-token" }),
      request("/api/performance", { token: "second-user-token" }),
      request("/api/resumes", { token: "second-user-token" }),
      request("/api/careers", { token: "second-user-token" }),
      request("/api/learning-paths", { token: "second-user-token" }),
      request("/api/interviews", { token: "second-user-token" }),
    ]);

  assert.deepEqual(admissions.body.enquiries, []);
  assert.deepEqual(performance.body.records, []);
  assert.deepEqual(resumes.body.resumes, []);
  assert.equal(careers.body.careers.length, 10);
  assert.equal(careers.body.students.length, 1);
  assert.equal(careers.body.students[0].fullName, "Second Owner Test Student");
  assert.deepEqual(careers.body.resumeAnalyses, []);
  assert.deepEqual(learningPaths.body.learningPaths, []);
  assert.deepEqual(interviews.body.interviews, []);
});

test("admission enquiries are private to the verified owner", async () => {
  const created = await request("/api/admissions", {
    token: "verified-user-token",
    method: "POST",
    body: {
      studentName: "Admission Test",
      email: "admission.test@example.test",
      phoneNumber: "+1 555 345 6789",
      dateOfBirth: "2005-05-10",
      gradePercentage: 82,
      previousQualification: "Higher Secondary",
      preferredCourse: "Computer Science",
      preferredDepartment: "Computing",
      academicYear: "2025-2026",
    },
  });
  assert.equal(created.status, 201);

  const enquiryId = created.body.enquiry.id;
  assert.equal(
    (await request("/api/admissions", {
      token: "second-user-token",
    })).body.enquiries.length,
    0,
  );
  assert.equal(
    (await request(`/api/admissions/${enquiryId}`, {
      token: "second-user-token",
    })).status,
    404,
  );
});

test("learning paths and interviews enforce owner checks on retrieval and mutation", async () => {
  const catalog = await request("/api/careers", {
    token: "verified-user-token",
  });
  const careerId = catalog.body.careers[0].id;

  const generatedPath = await request("/api/learning-paths/generate", {
    token: "verified-user-token",
    method: "POST",
    body: { profileType: "manual", careerId, profile: { skills: [] } },
  });
  assert.equal(generatedPath.status, 201);
  const path = generatedPath.body.learningPath;
  const taskId = path.stages[0].tasks[0].id;
  assert.equal(
    (await request(`/api/learning-paths/${path.id}`, {
      token: "second-user-token",
    })).status,
    404,
  );
  assert.equal(
    (await request(`/api/learning-paths/${path.id}/progress`, {
      token: "second-user-token",
      method: "PUT",
      body: { updates: [{ taskId, status: "Completed" }] },
    })).status,
    404,
  );
  assert.equal(
    (await request(`/api/learning-paths/${path.id}`, {
      token: "verified-user-token",
      method: "DELETE",
    })).status,
    200,
  );

  const generatedInterview = await request("/api/interviews/generate", {
    token: "verified-user-token",
    method: "POST",
    body: {
      profileType: "manual",
      careerId,
      difficulty: "Beginner",
      interviewType: "Mixed",
      questionCount: 3,
      generationMode: "rules",
    },
  });
  assert.equal(generatedInterview.status, 201);
  const interview = generatedInterview.body.interview;
  assert.equal(
    (await request(`/api/interviews/${interview.id}`, {
      token: "second-user-token",
    })).status,
    404,
  );
  assert.equal(
    (await request(`/api/interviews/${interview.id}/complete`, {
      token: "second-user-token",
      method: "POST",
    })).status,
    404,
  );
  assert.equal(
    (await request(`/api/interviews/${interview.id}`, {
      token: "verified-user-token",
      method: "DELETE",
    })).status,
    200,
  );
});
