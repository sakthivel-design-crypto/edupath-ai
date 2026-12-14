const defaultRoles = [
  {
    id: "backend-developer",
    name: "Backend Developer",
    requiredSkills: ["Node.js", "Express", "REST APIs", "SQL", "Git"],
  },
  {
    id: "frontend-developer",
    name: "Frontend Developer",
    requiredSkills: ["JavaScript", "TypeScript", "React", "HTML", "CSS"],
  },
  {
    id: "data-analyst",
    name: "Data Analyst",
    requiredSkills: ["SQL", "Python", "Excel", "Data Analysis", "Power BI"],
  },
  {
    id: "machine-learning-engineer",
    name: "Machine Learning Engineer",
    requiredSkills: ["Python", "Machine Learning", "TensorFlow", "SQL", "Git"],
  },
  {
    id: "product-manager",
    name: "Product Manager",
    requiredSkills: ["Communication", "Leadership", "Agile", "Data Analysis", "Problem Solving"],
  },
  {
    id: "ux-designer",
    name: "UX Designer",
    requiredSkills: ["Figma", "Communication", "User Research", "Prototyping", "Problem Solving"],
  },
];

function validateRoles(roles) {
  if (!Array.isArray(roles) || roles.length === 0 || roles.length > 50) {
    throw new Error("Resume role requirements must be a non-empty array of at most 50 roles.");
  }

  const seen = new Set();
  for (const role of roles) {
    if (
      !role ||
      typeof role.id !== "string" ||
      !/^[a-z0-9-]{2,60}$/.test(role.id) ||
      typeof role.name !== "string" ||
      role.name.trim().length === 0 ||
      role.name.length > 100 ||
      !Array.isArray(role.requiredSkills) ||
      role.requiredSkills.length === 0 ||
      role.requiredSkills.length > 50 ||
      role.requiredSkills.some(
        (skill) =>
          typeof skill !== "string" ||
          skill.trim().length === 0 ||
          skill.length > 80,
      ) ||
      seen.has(role.id)
    ) {
      throw new Error("A resume role requirement entry is invalid.");
    }
    seen.add(role.id);
  }

  return roles.map((role) => ({
    id: role.id,
    name: role.name.trim(),
    requiredSkills: [...new Set(role.requiredSkills.map((skill) => skill.trim()))],
  }));
}

function loadRoles() {
  const configured = process.env.RESUME_ROLE_REQUIREMENTS_JSON;
  if (!configured) return validateRoles(defaultRoles);

  let roles;
  try {
    roles = JSON.parse(configured);
  } catch {
    throw new Error("RESUME_ROLE_REQUIREMENTS_JSON must contain valid JSON.");
  }
  return validateRoles(roles);
}

const roles = loadRoles();

function getRoleById(roleId) {
  return roles.find((role) => role.id === roleId) ?? null;
}

function getPublicRoles() {
  return roles.map((role) => ({
    id: role.id,
    name: role.name,
    requiredSkills: [...role.requiredSkills],
  }));
}

module.exports = { getPublicRoles, getRoleById };
