const { getRoleById } = require("../config/resumeRoles");

const skillCatalog = [
  { name: "JavaScript", patterns: [/\bjavascript\b/i, /\bjs\b/i] },
  { name: "TypeScript", patterns: [/\btypescript\b/i, /\bts\b/i] },
  { name: "React", patterns: [/\breact(?:\.js)?\b/i] },
  { name: "Node.js", patterns: [/\bnode(?:\.js|js)\b/i] },
  { name: "Express", patterns: [/\bexpress(?:\.js)?\b/i] },
  { name: "Python", patterns: [/\bpython\b/i] },
  { name: "Java", patterns: [/\bjava\b/i] },
  { name: "C++", patterns: [/(?:^|[^a-z0-9])c\+\+(?=$|[^a-z0-9])/i] },
  { name: "C#", patterns: [/(?:^|[^a-z0-9])c#(?=$|[^a-z0-9])/i] },
  { name: ".NET", patterns: [/(?:^|[^a-z0-9])\.net(?=$|[^a-z0-9])/i] },
  { name: "HTML", patterns: [/\bhtml5?\b/i] },
  { name: "CSS", patterns: [/\bcss3?\b/i] },
  { name: "SQL", patterns: [/\bsql\b/i, /\bmysql\b/i, /\bpostgres(?:ql)?\b/i] },
  { name: "PostgreSQL", patterns: [/\bpostgres(?:ql)?\b/i] },
  { name: "MongoDB", patterns: [/\bmongodb\b/i] },
  { name: "Statistics", patterns: [/\bstatistics?\b/i] },
  { name: "Data Visualization", patterns: [/\bdata visuali[sz]ation\b/i] },
  { name: "Scikit-learn", patterns: [/\bscikit[\s-]?learn\b/i] },
  { name: "Mathematics", patterns: [/\bmathematics\b/i] },
  { name: "REST APIs", patterns: [/\brest(?:ful)?(?:\s+apis?)?\b/i, /\bapi development\b/i] },
  { name: "Git", patterns: [/\bgit(?:hub|lab)?\b/i] },
  { name: "Docker", patterns: [/\bdocker\b/i, /\bcontainers?\b/i] },
  { name: "CI/CD", patterns: [/\bci\s*\/\s*cd\b|\bcontinuous integration\b/i] },
  { name: "SIEM", patterns: [/\bsiem\b/i] },
  { name: "AWS", patterns: [/\baws\b/i, /\bamazon web services\b/i] },
  { name: "Azure", patterns: [/\bazure\b/i, /\bmicrosoft azure\b/i] },
  { name: "GCP", patterns: [/\bgcp\b/i, /\bgoogle cloud(?: platform)?\b/i] },
  { name: "Machine Learning", patterns: [/\bmachine learning\b/i, /\bml models?\b/i] },
  { name: "TensorFlow", patterns: [/\btensorflow\b/i] },
  { name: "Power BI", patterns: [/\bpower\s*bi\b/i] },
  { name: "Excel", patterns: [/\bexcel\b/i, /\bmicrosoft excel\b/i] },
  { name: "Analytics", patterns: [/\banalytics\b/i] },
  { name: "Data Analysis", patterns: [/\bdata analys(?:is|t)\b/i, /\bdata analytics\b/i] },
  { name: "Figma", patterns: [/\bfigma\b/i] },
  { name: "User Research", patterns: [/\buser research\b/i, /\busability research\b/i] },
  { name: "Prototyping", patterns: [/\bprototyp(?:e|es|ed|ing)\b/i] },
  { name: "UX Design", patterns: [/\bux design\b|\buser experience design\b/i] },
  { name: "Visual Design", patterns: [/\bvisual design\b/i] },
  { name: "Requirements Analysis", patterns: [/\brequirements? analysis\b|\brequirements? elicitation\b/i] },
  { name: "Process Modeling", patterns: [/\b(?:business\s+)?process modeling\b|\bprocess modelling\b/i] },
  { name: "SEO", patterns: [/\bseo\b|\bsearch engine optimization\b/i] },
  { name: "Content Marketing", patterns: [/\bcontent marketing\b/i] },
  { name: "Social Media", patterns: [/\bsocial media\b/i] },
  { name: "Copywriting", patterns: [/\bcopywriting\b|\bcopywriter\b/i] },
  { name: "Product Strategy", patterns: [/\bproduct strategy\b/i] },
  { name: "Market Research", patterns: [/\bmarket research\b/i] },
  { name: "Roadmapping", patterns: [/\broadmapping\b|\bproduct roadmap\b/i] },
  { name: "Agile", patterns: [/\bagile\b/i, /\bscrum\b/i] },
];

const softSkillCatalog = [
  { name: "Communication", pattern: /\bcommunication\b|\bcommunicate effectively\b/i },
  { name: "Leadership", pattern: /\bleadership\b|\bled teams?\b/i },
  { name: "Teamwork", pattern: /\bteamwork\b|\bcollaboration\b|\bcollaborative\b/i },
  { name: "Problem Solving", pattern: /\bproblem[- ]solving\b|\bsolve complex problems\b/i },
  { name: "Critical Thinking", pattern: /\bcritical thinking\b/i },
  { name: "Time Management", pattern: /\btime management\b/i },
  { name: "Adaptability", pattern: /\badaptability\b|\badaptable\b/i },
  { name: "Creativity", pattern: /\bcreativity\b|\bcreative thinking\b/i },
  { name: "Organization", pattern: /\borganiz(?:ation|ational) skills\b/i },
  { name: "Attention to Detail", pattern: /\battention to detail\b/i },
  { name: "Empathy", pattern: /\bempathetic\b|\bempathy\b/i },
];

const headingGroups = [
  { name: "Summary", pattern: /^(?:professional\s+)?(?:summary|profile|objective)$/i },
  { name: "Skills", pattern: /^(?:(?:technical|core|key)\s+)?skills?$/i },
  { name: "Experience", pattern: /^(?:(?:work|professional|employment)\s+)?experience|employment history$/i },
  { name: "Education", pattern: /^(?:education|academic background|qualifications?)$/i },
  { name: "Projects", pattern: /^(?:selected\s+)?projects?$/i },
  { name: "Certifications", pattern: /^(?:certifications?|licenses?|certificates?)$/i },
  { name: "Achievements", pattern: /^(?:achievements?|awards?|honors?)$/i },
];

const degreePatterns = [
  { name: "High school", pattern: /\bhigh school\b|\bsecondary school\b/i },
  { name: "Associate degree", pattern: /\bassociate(?:'s)? degree\b/i },
  { name: "Bachelor's degree", pattern: /\bbachelor(?:'s)?(?: degree)?\b|\bB\.?Sc\.?\b|\bB\.?A\.?\b|\bB\.?Eng\.?\b/i },
  { name: "Master's degree", pattern: /\bmaster(?:'s)?(?: degree)?\b|\bM\.?Sc\.?\b|\bM\.?A\.?\b|\bM\.?Eng\.?\b|\bM\.?B\.?A\.?\b/i },
  { name: "Doctoral degree", pattern: /\bPh\.?D\.?\b|\bdoctorate\b|\bdoctoral degree\b/i },
  { name: "Diploma", pattern: /\bdiploma\b/i },
];

function normalizeHeading(line) {
  return line
    .trim()
    .replace(/^[#•*\-\s]+|[:|\s]+$/g, "")
    .replace(/\s+/g, " ");
}

function extractSections(text) {
  const sections = new Map();
  let activeSection = null;
  for (const rawLine of text.split("\n")) {
    const line = normalizeHeading(rawLine);
    if (!line) continue;

    const heading = headingGroups.find((group) => group.pattern.test(line));
    if (heading) {
      activeSection = heading.name;
      if (!sections.has(activeSection)) sections.set(activeSection, []);
      continue;
    }

    if (activeSection) sections.get(activeSection).push(line);
  }
  return sections;
}

function detectSkills(text, catalog, getPattern) {
  return catalog
    .filter((entry) => getPattern(entry).some((pattern) => pattern.test(text)))
    .map((entry) => entry.name);
}

function getRoleSkillPattern(skill) {
  const knownSkill = [...skillCatalog, ...softSkillCatalog].find(
    (entry) => entry.name.toLowerCase() === skill.toLowerCase(),
  );
  if (knownSkill) return knownSkill.patterns ?? [knownSkill.pattern];

  const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [new RegExp(`(^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`, "i")];
}

function detectAchievements(text, sections) {
  const achievementLines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 12 &&
        (/\b\d+(?:\.\d+)?\s*%/.test(line) ||
          /\b(?:increased|improved|reduced|saved|grew|raised|delivered|achieved)\b/i.test(line)),
    );
  const achievementSectionCount = (sections.get("Achievements") ?? [])
    .filter((line) => line.length > 3).length;
  return Math.min(20, achievementLines.length + achievementSectionCount);
}

function getAtsAssessment({ matchingSkills, requiredSkillCount, education, experience, projects, certifications, structure }) {
  const skillPoints = Math.round(
    (30 * matchingSkills.length) / requiredSkillCount,
  );
  const criteria = [
    {
      name: "Relevant skills",
      weight: 30,
      points: skillPoints,
      explanation: `${matchingSkills.length} of ${requiredSkillCount} selected-role skills detected.`,
    },
    {
      name: "Education",
      weight: 15,
      points: education.present ? 15 : 0,
      explanation: education.present ? "Education details or a degree are present." : "No education details were detected.",
    },
    {
      name: "Experience",
      weight: 20,
      points: experience.present ? 20 : 0,
      explanation: experience.present ? "A work experience section or employment details are present." : "No work experience details were detected.",
    },
    {
      name: "Projects",
      weight: 15,
      points: projects.present ? 15 : 0,
      explanation: projects.present ? "A projects section with content is present." : "No project details were detected.",
    },
    {
      name: "Certifications",
      weight: 10,
      points: certifications.present ? 10 : 0,
      explanation: certifications.present ? "A certification or license was detected." : "No certifications were detected.",
    },
    {
      name: "Resume structure",
      weight: 10,
      points: structure.hasContact && structure.sections.length >= 3
        ? 10
        : structure.hasContact || structure.sections.length >= 3
          ? 5
          : 0,
      explanation: "Based on detected contact details and recognizable resume sections.",
    },
  ];
  const score = criteria.reduce((sum, item) => sum + item.points, 0);

  return {
    score,
    label: score >= 80 ? "Strong demo readiness" : score >= 60 ? "Developing demo readiness" : "Needs improvement",
    criteria,
    disclaimer: "Transparent demo score only. This is not a score from a commercial ATS or a guarantee of application outcomes.",
  };
}

function analyzeResumeText(text, roleId) {
  const role = getRoleById(roleId);
  if (!role) return null;

  const sections = extractSections(text);
  const sectionContent = (name) => (sections.get(name) ?? []).filter((line) => line.length > 2);
  const technicalSkills = detectSkills(text, skillCatalog, (entry) => entry.patterns);
  const softSkills = detectSkills(text, softSkillCatalog, (entry) => [entry.pattern]);
  const matchingSkills = role.requiredSkills.filter((skill) =>
    getRoleSkillPattern(skill).some((pattern) => pattern.test(text)),
  );
  const missingSkills = role.requiredSkills.filter(
    (skill) => !matchingSkills.some((match) => match.toLowerCase() === skill.toLowerCase()),
  );
  const educationSections = sectionContent("Education");
  const degreeTypes = degreePatterns
    .filter((degree) => degree.pattern.test(text))
    .map((degree) => degree.name);
  const hasEducationText = /\b(?:university|college|degree|diploma|graduat(?:e|ed|ion))\b/i.test(text);
  const experienceContent = sectionContent("Experience");
  const hasExperienceText = /\b(?:work experience|professional experience|employment history)\b/i.test(text);
  const projectContent = sectionContent("Projects");
  const certificationContent = sectionContent("Certifications");
  const hasCertificationKeyword = /\b(?:certification|certified|license|licen[cs]e)\b/i.test(text);
  const achievementsCount = detectAchievements(text, sections);
  const contactDetected = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text) &&
    /(?:\+?\d[\d\s().-]{5,}\d)/.test(text);
  const detectedSections = [...sections.keys()];
  const structure = {
    sections: detectedSections,
    hasContact: contactDetected,
    completeness: Math.round(
      ((detectedSections.length + (contactDetected ? 1 : 0)) / (headingGroups.length + 1)) * 100,
    ),
    missingSections: headingGroups
      .filter((heading) => !sections.has(heading.name))
      .map((heading) => heading.name),
  };
  const education = {
    present: educationSections.length > 0 || hasEducationText,
    degreeTypes,
  };
  const experience = {
    present: experienceContent.length > 0 || hasExperienceText,
    quantifiedAchievementSignals: achievementsCount,
  };
  const projects = {
    present: projectContent.length > 0,
    estimatedProjectCount: Math.min(
      20,
      projectContent.filter((line) => line.length > 8).length,
    ),
  };
  const certifications = {
    present: certificationContent.length > 0 || hasCertificationKeyword,
    detectedCount: Math.min(
      20,
      Math.max(
        certificationContent.filter((line) => line.length > 8).length,
        (text.match(/\b(?:certification|certified|license|licen[cs]e)\b/gi) ?? []).length,
      ),
    ),
  };
  const atsReadiness = getAtsAssessment({
    matchingSkills,
    requiredSkillCount: role.requiredSkills.length,
    education,
    experience,
    projects,
    certifications,
    structure,
  });
  const matchPercentage = Math.round(
    (matchingSkills.length / role.requiredSkills.length) * 100,
  );
  const recommendations = [];
  if (missingSkills.length > 0) {
    recommendations.push(
      `Add evidence for ${missingSkills.slice(0, 4).join(", ")} if you have those skills.`,
    );
  }
  if (!education.present) recommendations.push("Add a concise education section with qualification and institution details.");
  if (!experience.present) recommendations.push("Add relevant work, internship, or volunteer experience.");
  if (!projects.present) recommendations.push("Include projects with your contribution, tools used, and measurable outcomes.");
  if (!certifications.present) recommendations.push("List relevant certifications or licenses, if applicable.");
  if (!contactDetected) recommendations.push("Ensure your resume includes a professional email address and phone number.");
  if (recommendations.length === 0) {
    recommendations.push("Tailor the experience and project bullets to the selected role and quantify outcomes where possible.");
  }

  const textWordCount = text.split(/\s+/).filter(Boolean).length;
  return {
    analysisMode: "rules",
    analysisLabel: "Rule-based demo analysis",
    atsReadiness,
    targetRole: { id: role.id, name: role.name },
    roleMatch: {
      percentage: matchPercentage,
      matchedSkills: matchingSkills,
      missingSkills,
      requiredSkills: [...role.requiredSkills],
      suggestedKeywords: [...missingSkills],
      recommendations,
    },
    skills: {
      technical: technicalSkills,
      soft: softSkills,
      targetRoleMatched: matchingSkills,
      targetRoleMissing: missingSkills,
    },
    education,
    experience,
    projects,
    certifications,
    achievements: {
      quantifiedAchievementSignals: achievementsCount,
      sectionDetected: sections.has("Achievements"),
    },
    structure: {
      ...structure,
      wordCount: textWordCount,
    },
    summary: `Rule-based scan detected ${technicalSkills.length} technical skills, ${softSkills.length} soft skills, and ${detectedSections.length} recognizable sections.`,
  };
}

module.exports = { analyzeResumeText };
