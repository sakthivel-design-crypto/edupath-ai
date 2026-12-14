const rawMinimum = process.env.ADMISSION_DEMO_MIN_PERCENTAGE;
const minimumPercentage = rawMinimum === undefined ? 50 : Number(rawMinimum);

if (
  !Number.isFinite(minimumPercentage) ||
  minimumPercentage < 0 ||
  minimumPercentage > 100
) {
  throw new Error("ADMISSION_DEMO_MIN_PERCENTAGE must be a number from 0 to 100.");
}

function getEligibilityCriteria() {
  return {
    type: "demo",
    minimumPercentage,
    description: `Demo rule only: 12th Grade Percentage must be at least ${minimumPercentage}%. This is not an official institutional admission rule.`,
  };
}

function checkEligibility(gradePercentage) {
  const eligible = gradePercentage >= minimumPercentage;

  return {
    status: eligible ? "eligible" : "not_eligible",
    reason: eligible
      ? `${gradePercentage}% meets the configured demo minimum of ${minimumPercentage}%.`
      : `${gradePercentage}% is below the configured demo minimum of ${minimumPercentage}%.`,
    threshold: minimumPercentage,
  };
}

module.exports = { checkEligibility, getEligibilityCriteria };
