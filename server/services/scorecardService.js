const AcademySetting = require('../models/AcademySetting');

const DEFAULT_GRADING_SCALE = [
  { minPercentage: 90, grade: 'A+', gpa: 10 },
  { minPercentage: 80, grade: 'A', gpa: 9 },
  { minPercentage: 70, grade: 'B+', gpa: 8 },
  { minPercentage: 60, grade: 'B', gpa: 7 },
  { minPercentage: 50, grade: 'C', gpa: 6 },
  { minPercentage: 40, grade: 'D', gpa: 5 },
  { minPercentage: 0, grade: 'F', gpa: 0 },
];

async function calculateScorecardMetrics(components = []) {
  let activeWeightSum = 0;
  let weightedSum = 0;

  for (const comp of components) {
    if (comp.marksObtained !== null && comp.marksObtained !== undefined && comp.totalMarks > 0) {
      const weight = comp.finalWeightage ?? comp.currentWeightage ?? 0;
      if (weight > 0) {
        const pct = (comp.marksObtained / comp.totalMarks) * 100;
        weightedSum += pct * weight;
        activeWeightSum += weight;
      }
    }
  }

  if (activeWeightSum === 0) {
    return { weightedPercentage: null, grade: '-', gpa: null };
  }

  const weightedPercentage = Number((weightedSum / activeWeightSum).toFixed(2));
  const settings = await AcademySetting.findOne({ key: 'global' }).lean();
  const scale =
    settings?.gradingScale && settings.gradingScale.length > 0
      ? [...settings.gradingScale].sort((a, b) => b.minPercentage - a.minPercentage)
      : DEFAULT_GRADING_SCALE;

  const matched = scale.find((rule) => weightedPercentage >= rule.minPercentage) || {
    grade: 'F',
    gpa: 0,
  };

  return {
    weightedPercentage,
    grade: matched.grade,
    gpa: matched.gpa,
  };
}

module.exports = { calculateScorecardMetrics, DEFAULT_GRADING_SCALE };
