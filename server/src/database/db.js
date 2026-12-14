const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");

const configuredPath = process.env.DATABASE_PATH;
const databasePath = configuredPath === ":memory:"
  ? ":memory:"
  : configuredPath
    ? path.resolve(process.cwd(), configuredPath)
    : path.resolve(__dirname, "..", "..", "data", "edupath.sqlite");

if (databasePath !== ":memory:") {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
}

const db = new Database(databasePath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
  CREATE TABLE IF NOT EXISTS app_users (
    uid TEXT PRIMARY KEY NOT NULL,
    email TEXT,
    display_name TEXT,
    photo_url TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS admission_enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_uid TEXT NOT NULL REFERENCES app_users(uid) ON DELETE CASCADE,
    student_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone_number TEXT NOT NULL,
    date_of_birth TEXT NOT NULL,
    grade_percentage REAL NOT NULL CHECK (grade_percentage >= 0 AND grade_percentage <= 100),
    previous_qualification TEXT NOT NULL,
    preferred_course TEXT NOT NULL,
    preferred_department TEXT NOT NULL,
    academic_year TEXT NOT NULL,
    eligibility_status TEXT NOT NULL CHECK (eligibility_status IN ('eligible', 'not_eligible')),
    eligibility_reason TEXT NOT NULL,
    eligibility_threshold REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_admission_enquiries_course
    ON admission_enquiries (preferred_course);
  CREATE INDEX IF NOT EXISTS idx_admission_enquiries_status
    ON admission_enquiries (eligibility_status);

  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_uid TEXT NOT NULL REFERENCES app_users(uid) ON DELETE CASCADE,
    student_id TEXT NOT NULL COLLATE NOCASE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone_number TEXT NOT NULL,
    date_of_birth TEXT NOT NULL,
    gender TEXT NOT NULL CHECK (gender IN ('Female', 'Male', 'Non-binary', 'Other', 'Prefer not to say')),
    department TEXT NOT NULL,
    course TEXT NOT NULL,
    academic_year TEXT NOT NULL CHECK (academic_year GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9]'),
    semester INTEGER NOT NULL CHECK (semester BETWEEN 1 AND 12),
    enrollment_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_students_department ON students (department);
  CREATE INDEX IF NOT EXISTS idx_students_course ON students (course);
  CREATE INDEX IF NOT EXISTS idx_students_academic_year ON students (academic_year);

  CREATE TABLE IF NOT EXISTS attendance_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    attendance_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Present', 'Absent', 'Late')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (student_id, attendance_date)
  );

  CREATE INDEX IF NOT EXISTS idx_attendance_records_student_date
    ON attendance_records (student_id, attendance_date DESC);

  CREATE TABLE IF NOT EXISTS performance_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    academic_year TEXT NOT NULL CHECK (academic_year GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9]'),
    subject TEXT NOT NULL,
    semester INTEGER NOT NULL CHECK (semester BETWEEN 1 AND 12),
    internal_assessment_marks REAL NOT NULL CHECK (internal_assessment_marks >= 0),
    internal_max_marks REAL NOT NULL CHECK (internal_max_marks > 0),
    assignment_marks REAL NOT NULL CHECK (assignment_marks >= 0),
    assignment_max_marks REAL NOT NULL CHECK (assignment_max_marks > 0),
    examination_marks REAL NOT NULL CHECK (examination_marks >= 0),
    examination_max_marks REAL NOT NULL CHECK (examination_max_marks > 0),
    total_marks REAL NOT NULL CHECK (
      ABS(total_marks - (internal_assessment_marks + assignment_marks + examination_marks)) < 0.01
    ),
    total_possible REAL NOT NULL CHECK (
      ABS(total_possible - (internal_max_marks + assignment_max_marks + examination_max_marks)) < 0.01
    ),
    grade TEXT NOT NULL CHECK (grade IN ('A', 'B', 'C', 'D', 'F')),
    assessment_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (internal_assessment_marks <= internal_max_marks),
    CHECK (assignment_marks <= assignment_max_marks),
    CHECK (examination_marks <= examination_max_marks)
  );

  CREATE INDEX IF NOT EXISTS idx_performance_records_student_date
    ON performance_records (student_id, assessment_date DESC);
  CREATE INDEX IF NOT EXISTS idx_performance_records_subject
    ON performance_records (subject);

  CREATE TABLE IF NOT EXISTS resume_analyses (
    id TEXT PRIMARY KEY,
    owner_uid TEXT NOT NULL REFERENCES app_users(uid) ON DELETE CASCADE,
    storage_name TEXT NOT NULL UNIQUE,
    original_name TEXT NOT NULL,
    extension TEXT NOT NULL CHECK (extension IN ('.pdf', '.docx')),
    size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
    target_role_id TEXT NOT NULL,
    target_role_name TEXT NOT NULL,
    analysis_mode TEXT NOT NULL CHECK (analysis_mode IN ('rules', 'gemini')),
    analysis_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_resume_analyses_created
    ON resume_analyses (created_at DESC, id DESC);

  CREATE TABLE IF NOT EXISTS career_recommendations (
    id TEXT PRIMARY KEY,
    owner_uid TEXT NOT NULL REFERENCES app_users(uid) ON DELETE CASCADE,
    student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
    resume_analysis_id TEXT REFERENCES resume_analyses(id) ON DELETE SET NULL,
    input_json TEXT NOT NULL,
    result_json TEXT NOT NULL,
    engine_mode TEXT NOT NULL CHECK (engine_mode IN ('rules', 'gemini')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_career_recommendations_student_created
    ON career_recommendations (student_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS learning_paths (
    id TEXT PRIMARY KEY,
    owner_uid TEXT NOT NULL REFERENCES app_users(uid) ON DELETE CASCADE,
    student_record_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
    student_public_id TEXT,
    career_id TEXT NOT NULL,
    career_name TEXT NOT NULL,
    profile_type TEXT NOT NULL CHECK (profile_type IN ('student', 'manual')),
    profile_label TEXT NOT NULL,
    plan_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_learning_paths_created
    ON learning_paths (created_at DESC, id DESC);
  CREATE INDEX IF NOT EXISTS idx_learning_paths_student_created
    ON learning_paths (student_record_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS interview_sessions (
    id TEXT PRIMARY KEY,
    owner_uid TEXT NOT NULL REFERENCES app_users(uid) ON DELETE CASCADE,
    student_record_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
    student_public_id TEXT,
    career_id TEXT NOT NULL,
    career_name TEXT NOT NULL,
    profile_type TEXT NOT NULL CHECK (profile_type IN ('student', 'manual')),
    profile_label TEXT NOT NULL,
    difficulty TEXT NOT NULL CHECK (difficulty IN ('Beginner', 'Intermediate', 'Advanced')),
    interview_type TEXT NOT NULL CHECK (interview_type IN ('Technical', 'HR', 'Mixed')),
    generation_mode TEXT NOT NULL CHECK (generation_mode IN ('rules', 'gemini')),
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
    question_count INTEGER NOT NULL CHECK (question_count BETWEEN 3 AND 20),
    overall_score REAL CHECK (overall_score IS NULL OR (overall_score >= 0 AND overall_score <= 100)),
    context_json TEXT NOT NULL,
    report_json TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_interview_sessions_created
    ON interview_sessions (created_at DESC, id DESC);
  CREATE INDEX IF NOT EXISTS idx_interview_sessions_student_created
    ON interview_sessions (student_record_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_interview_sessions_status
    ON interview_sessions (status, updated_at DESC);

  CREATE TABLE IF NOT EXISTS interview_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
    sequence INTEGER NOT NULL CHECK (sequence BETWEEN 1 AND 20),
    category TEXT NOT NULL CHECK (category IN ('technical', 'hr', 'scenario')),
    focus_skill TEXT NOT NULL,
    prompt TEXT NOT NULL,
    answer_guidance TEXT NOT NULL,
    answer_text TEXT,
    evaluation_json TEXT,
    answered_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (session_id, sequence)
  );

  CREATE INDEX IF NOT EXISTS idx_interview_questions_session
    ON interview_questions (session_id, sequence);
`);

const ownedTables = [
  "admission_enquiries",
  "students",
  "resume_analyses",
  "career_recommendations",
  "learning_paths",
  "interview_sessions",
];
for (const table of ownedTables) {
  const columns = db.pragma(`table_info(${table})`);
  if (!columns.some((column) => column.name === "owner_uid")) {
    db.exec(`
      ALTER TABLE ${table}
      ADD COLUMN owner_uid TEXT REFERENCES app_users(uid) ON DELETE CASCADE;
    `);
  }
}

const studentUniqueIndexes = db.pragma("index_list(students)")
  .filter((index) => index.unique)
  .map((index) => {
    const indexName = index.name.replace(/"/g, '""');
    return db.pragma(`index_info("${indexName}")`)
      .map((column) => column.name?.toLocaleLowerCase());
  });
const hasGlobalStudentIdUniqueIndex = studentUniqueIndexes.some(
  (columns) => columns.length === 1 && columns[0] === "student_id",
);

if (hasGlobalStudentIdUniqueIndex) {
  db.pragma("foreign_keys = OFF");
  try {
    const migrateStudents = db.transaction(() => {
      db.exec(`
        CREATE TABLE students_rebuild (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          owner_uid TEXT REFERENCES app_users(uid) ON DELETE CASCADE,
          student_id TEXT NOT NULL COLLATE NOCASE,
          full_name TEXT NOT NULL,
          email TEXT NOT NULL,
          phone_number TEXT NOT NULL,
          date_of_birth TEXT NOT NULL,
          gender TEXT NOT NULL CHECK (gender IN ('Female', 'Male', 'Non-binary', 'Other', 'Prefer not to say')),
          department TEXT NOT NULL,
          course TEXT NOT NULL,
          academic_year TEXT NOT NULL CHECK (academic_year GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9]'),
          semester INTEGER NOT NULL CHECK (semester BETWEEN 1 AND 12),
          enrollment_date TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        INSERT INTO students_rebuild (
          id, owner_uid, student_id, full_name, email, phone_number,
          date_of_birth, gender, department, course, academic_year,
          semester, enrollment_date, status, created_at, updated_at
        )
        SELECT
          id, owner_uid, student_id, full_name, email, phone_number,
          date_of_birth, gender, department, course, academic_year,
          semester, enrollment_date, status, created_at, updated_at
        FROM students;

        DROP TABLE students;
        ALTER TABLE students_rebuild RENAME TO students;
      `);
    });
    migrateStudents();
  } finally {
    db.pragma("foreign_keys = ON");
  }
}

db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_students_owner_student_id
    ON students (owner_uid, student_id COLLATE NOCASE);
  CREATE INDEX IF NOT EXISTS idx_students_department
    ON students (department);
  CREATE INDEX IF NOT EXISTS idx_students_course
    ON students (course);
  CREATE INDEX IF NOT EXISTS idx_students_academic_year
    ON students (academic_year);
  CREATE INDEX IF NOT EXISTS idx_admission_enquiries_owner_created
    ON admission_enquiries (owner_uid, created_at DESC, id DESC);
  CREATE INDEX IF NOT EXISTS idx_students_owner_name
    ON students (owner_uid, full_name COLLATE NOCASE);
  CREATE INDEX IF NOT EXISTS idx_resume_analyses_owner_created
    ON resume_analyses (owner_uid, created_at DESC, id DESC);
  CREATE INDEX IF NOT EXISTS idx_career_recommendations_owner_created
    ON career_recommendations (owner_uid, created_at DESC, id DESC);
  CREATE INDEX IF NOT EXISTS idx_learning_paths_owner_created
    ON learning_paths (owner_uid, created_at DESC, id DESC);
  CREATE INDEX IF NOT EXISTS idx_interview_sessions_owner_created
    ON interview_sessions (owner_uid, updated_at DESC, id DESC);
`);

const performanceColumns = db.pragma("table_info(performance_records)");
if (!performanceColumns.some((column) => column.name === "academic_year")) {
  db.exec(`
    ALTER TABLE performance_records
    ADD COLUMN academic_year TEXT NOT NULL DEFAULT '2000-2001';
  `);
  db.prepare(`
    UPDATE performance_records
    SET academic_year = (
      SELECT academic_year
      FROM students
      WHERE students.id = performance_records.student_id
    )
  `).run();
}

module.exports = db;
