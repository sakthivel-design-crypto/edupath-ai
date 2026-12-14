function normalize(value) {
  return String(value).toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}

function getCategorySequence(interviewType) {
  if (interviewType === "Technical") return ["technical", "scenario"];
  if (interviewType === "HR") return ["hr", "scenario"];
  return ["technical", "hr", "scenario"];
}

function getTechnicalPrompt(career, skill, difficulty, index, evidence) {
  const difficultyPrompt = {
    Beginner: `Explain ${skill} in simple terms and give a small example of how it could be used in a ${career.name} task.`,
    Intermediate: `Describe how you would apply ${skill} to a realistic ${career.name} task. Explain your approach, one trade-off, and how you would check the result.`,
    Advanced: `Design a robust ${career.name} solution that uses ${skill}. Explain your assumptions, edge cases, trade-offs, and how you would evaluate the result.`,
  };
  if (evidence) {
    return `The selected profile lists ${skill}. ${difficultyPrompt[difficulty]} Use an example only if it reflects your real experience; otherwise explain what you have studied and what you would try next.`;
  }
  return difficultyPrompt[difficulty];
}

function getScenarioPrompt(career, skill, difficulty, index, subjectSignal) {
  const responsibility = career.responsibilities[index % career.responsibilities.length];
  if (subjectSignal) {
    const subjectCue = subjectSignal.signal === "review"
      ? "If you were revisiting a concept from"
      : "If you were building on a concept from";
    return `${subjectCue} ${subjectSignal.subject}, how could it help with a ${career.name} task such as "${responsibility}", and what would you verify?`;
  }
  const prompts = {
    Beginner: `Imagine you are new to a ${career.name} task: ${responsibility.toLocaleLowerCase()}. How would you break it into a few manageable steps, and where might ${skill} help?`,
    Intermediate: `A team asks you to ${responsibility.toLocaleLowerCase()}, but the requirements are incomplete. How would you clarify the goal, use ${skill}, and check for risks?`,
    Advanced: `You are responsible for ${responsibility.toLocaleLowerCase()} under a tight constraint. Explain a defensible plan using ${skill}, including trade-offs, failure cases, and how you would validate the outcome.`,
  };
  return prompts[difficulty];
}

function getHrPrompt(career, skill, difficulty, evidence) {
  if (evidence) {
    return `The selected profile lists ${skill}. Describe a real learning, class, project, volunteer, or work experience that shows how you developed or used it. What was your role, what did you learn, and what would you improve?`;
  }
  const prompts = {
    Beginner: `What interests you about exploring ${career.name}, and what is one skill you would like to develop first?`,
    Intermediate: `Tell me about a real time you worked with others toward a goal. What was your role, how did you handle a challenge, and what did you learn?`,
    Advanced: `Describe a real situation where you received difficult feedback or had to change your approach. How did you respond, and what evidence shows what you learned?`,
  };
  return prompts[difficulty];
}

function getGuidance(category, focusSkill) {
  if (category === "hr") {
    return "Use a real example from class, a personal project, volunteering, or work. Explain the context, your actions, the outcome, and one reflection; do not invent experience.";
  }
  if (category === "scenario") {
    return `Clarify the goal and constraints, outline steps that use ${focusSkill}, identify risks, and explain how you would validate the result.`;
  }
  return `Define ${focusSkill}, explain a practical example, and mention a limitation, trade-off, or test.`;
}

function buildRuleQuestions({ career, difficulty, interviewType, questionCount, evidenceSkills, academicContext }) {
  const categories = getCategorySequence(interviewType);
  const technicalSkills = career.requiredTechnicalSkills.length
    ? career.requiredTechnicalSkills
    : [career.name];
  const softSkills = career.requiredSoftSkills.length
    ? career.requiredSoftSkills
    : ["Communication"];
  const relevantSubjects = academicContext?.relevantSubjectSignals ?? [];
  const evidenceSet = new Set(evidenceSkills.map(normalize));

  return Array.from({ length: questionCount }, (_, index) => {
    const category = categories[index % categories.length];
    const focusSkill = category === "hr"
      ? softSkills[Math.floor(index / categories.length) % softSkills.length]
      : technicalSkills[Math.floor(index / categories.length) % technicalSkills.length];
    const hasEvidence = evidenceSet.has(normalize(focusSkill));
    const subjectSignal = category === "scenario" && relevantSubjects.length > 0
      ? relevantSubjects[Math.floor(index / categories.length) % relevantSubjects.length]
      : null;
    const prompt = category === "technical"
      ? getTechnicalPrompt(career, focusSkill, difficulty, index, hasEvidence)
      : category === "hr"
        ? getHrPrompt(career, focusSkill, difficulty, hasEvidence)
        : getScenarioPrompt(career, focusSkill, difficulty, index, subjectSignal);

    return {
      sequence: index + 1,
      category,
      focusSkill,
      prompt,
      answerGuidance: getGuidance(category, focusSkill),
    };
  });
}

module.exports = { buildRuleQuestions };
