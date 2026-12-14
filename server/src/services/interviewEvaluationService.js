function getWords(value) {
  return value.toLocaleLowerCase().match(/[a-z0-9+#.]+/g) ?? [];
}

function roundScore(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function scoreAnswer(question, answer) {
  const words = getWords(answer);
  const uniqueWords = new Set(words);
  const answerText = answer.toLocaleLowerCase();
  const skillTokens = getWords(question.focusSkill).filter((token) => token.length > 2);
  const skillMatches = skillTokens.filter((token) => answerText.includes(token)).length;
  const wordCount = words.length;
  const hasExample = /\b(example|for instance|such as|e\.g\.)\b/i.test(answer);
  const hasReasoning = /\b(because|therefore|so that|as a result|trade[- ]?off|risk|test|measure|validate|learned|improved)\b/i.test(answer);
  const hasStructure = /[.!?]/.test(answer) || /\b(first|then|finally|however|because|result)\b/i.test(answer);

  const relevance = roundScore(
    (wordCount >= 8 ? 45 : wordCount * 5) +
    (skillTokens.length === 0 ? 20 : 35 * (skillMatches / skillTokens.length)) +
    (hasExample ? 10 : 0),
  );
  const completeness = roundScore(
    (wordCount >= 8 ? 35 : wordCount * 4) +
    (wordCount >= 20 ? 20 : 0) +
    (wordCount >= 45 ? 20 : 0) +
    (wordCount >= 80 ? 15 : 0) +
    (hasExample ? 10 : 0),
  );
  const clarity = roundScore(
    (wordCount >= 8 ? 45 : wordCount * 5) +
    (hasStructure ? 25 : 0) +
    (hasReasoning ? 20 : 0) +
    (uniqueWords.size >= 12 ? 10 : 0),
  );
  const criteria = [
    {
      name: "Relevance",
      score: relevance,
      explanation: skillMatches > 0
        ? `The response uses ${skillMatches} of ${Math.max(1, skillTokens.length)} focus-skill terms.`
        : "No focus-skill term was detected; synonyms and meaning are not reliably recognized by this demo check.",
    },
    {
      name: question.category === "hr" ? "Behavioral evidence" : "Technical concept coverage (demo proxy)",
      score: question.category === "hr"
        ? roundScore((wordCount >= 20 ? 40 : wordCount * 2) + (hasExample ? 20 : 0) + (hasReasoning ? 20 : 0) + (hasStructure ? 20 : 0))
        : roundScore((skillTokens.length === 0 ? 35 : (skillMatches / skillTokens.length) * 55) + (hasExample ? 15 : 0) + (hasReasoning ? 20 : 0) + (wordCount >= 20 ? 10 : 0)),
      explanation: question.category === "hr"
        ? "Checks for a concrete example and reflection cues; it does not verify that the experience occurred."
        : "Checks for focus-skill words and explanation cues only; it does not verify factual technical correctness.",
    },
    {
      name: "Clarity",
      score: clarity,
      explanation: hasStructure
        ? "Sentence and reasoning cues were detected."
        : "Add sentence structure and explain the reasoning behind your approach.",
    },
    {
      name: "Completeness",
      score: completeness,
      explanation: `${wordCount} words were submitted; the demo rubric rewards developed answers and examples.`,
    },
  ];
  const score = roundScore(criteria.reduce((total, criterion) => total + criterion.score, 0) / criteria.length);
  const strengths = [];
  const areasForImprovement = [];
  if (relevance >= 60) strengths.push("Addressed the question focus.");
  else areasForImprovement.push("Connect your answer more directly to the question and its focus skill.");
  if (clarity >= 65) strengths.push("Included explanation or structure cues.");
  else areasForImprovement.push("Use a clearer sequence of steps and explain why you chose them.");
  if (completeness >= 65) strengths.push("Provided a developed response.");
  else areasForImprovement.push("Add a concrete example, supporting detail, and a short reflection.");
  if (question.category === "hr" && !hasExample) {
    areasForImprovement.push("Use a real class, project, volunteer, or work example rather than a hypothetical achievement.");
  }
  if (areasForImprovement.length === 0) {
    areasForImprovement.push("Keep practicing concise explanations and mention limitations or lessons learned.");
  }

  return {
    score,
    criteria,
    strengths,
    areasForImprovement,
    answerGuidance: question.answerGuidance,
    learningRecommendations: [
      `Practice explaining ${question.focusSkill} with a small example and clear reasoning.`,
      "Use the selected career's configured learning roadmap to choose a related topic or project.",
    ],
    label: "Rule-based demo assessment",
    disclaimer: "This heuristic checks text length and simple word/structure cues. It cannot judge truth, nuanced relevance, or technical correctness and does not predict hiring outcomes.",
  };
}

function buildInterviewReport(questions) {
  const answered = questions.filter((question) => question.evaluation);
  const score = answered.length === 0
    ? 0
    : roundScore(answered.reduce((sum, question) => sum + question.evaluation.score, 0) / answered.length);
  const strengths = [...new Set(answered.flatMap((question) => question.evaluation.strengths))].slice(0, 6);
  const areasForImprovement = [...new Set(answered.flatMap((question) => question.evaluation.areasForImprovement))].slice(0, 8);
  const learningRecommendations = [...new Set(
    answered.flatMap((question) => question.evaluation.learningRecommendations),
  )].slice(0, 8);

  return {
    overallScore: score,
    scoreLabel: "Demo practice score",
    answeredCount: answered.length,
    questionCount: questions.length,
    strengths,
    areasForImprovement,
    learningRecommendations,
    criteriaDisclosure: "Each answer uses the same transparent demo rubric: relevance, clarity, completeness, and a technical concept-coverage proxy or behavioral-evidence cue. The proxy does not validate factual accuracy.",
    disclaimer: "Practice feedback only. This score is not an official hiring decision, a scientifically validated assessment, or a predictor of employment success.",
  };
}

module.exports = { buildInterviewReport, scoreAnswer };
