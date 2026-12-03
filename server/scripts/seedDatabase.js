const ClassModel = require('../models/Class');
const Subject = require('../models/Subject');
const AcademySetting = require('../models/AcademySetting');
const { DEFAULT_GRADING_SCALE } = require('../services/scorecardService');
const { bootstrapAdmin } = require('./bootstrapAdmin');

const CLASS_CATALOG = [
  { number: 1, level: 'Primary Foundation', desc: 'Curious minds build early reading fluency, number sense, creative expression, and environmental awareness.', color: '#F73918', ill: 'primary' },
  { number: 2, level: 'Primary Foundation', desc: 'Strengthening phonics, mental arithmetic, storytelling, and joyful discovery through guided activities.', color: '#E5A413', ill: 'primary' },
  { number: 3, level: 'Primary Explorer', desc: 'Developing logical reasoning, structured writing, multiplication mastery, and hands-on science observation.', color: '#3F22D3', ill: 'explorer' },
  { number: 4, level: 'Primary Explorer', desc: 'Fractions, geometry basics, comprehension skills, and Indian heritage explorations with interactive quizzes.', color: '#0EA5E9', ill: 'explorer' },
  { number: 5, level: 'Primary Milestone', desc: 'Transitioning to analytical problem solving, decimals, experimental science, and digital literacy.', color: '#10B981', ill: 'milestone' },
  { number: 6, level: 'Middle School', desc: 'Foundations of algebra, ratios, physics phenomena, ancient history, and introductory computational thinking.', color: '#3F22D3', ill: 'middle' },
  { number: 7, level: 'Middle School', desc: 'Linear equations, triangles, acids & bases, civics, and structured coding logic with weekly challenges.', color: '#6366F1', ill: 'middle' },
  { number: 8, level: 'Middle School Mastery', desc: 'Preparing for senior academics with algebraic identities, force & pressure, cell biology, and Python basics.', color: '#EC4899', ill: 'middle' },
  { number: 9, level: 'Secondary Foundation', desc: 'High-rigor board & Olympiad readiness covering polynomials, motion, atoms, and structured programming.', color: '#3F22D3', ill: 'secondary' },
  { number: 10, level: 'Board Exam Excellence', desc: 'Comprehensive Class 10 board mastery with full mock tests, PYQs, analytics, and personalized scorecards.', color: '#F73918', ill: 'board' },
  { number: 11, level: 'Senior Secondary', desc: 'Deep conceptual rigor in Calculus, Mechanics, Organic Chemistry, Data Structures, and competitive prep.', color: '#E5A413', ill: 'senior' },
  { number: 12, level: 'Senior Secondary & JEE/NEET', desc: 'Flagship Class 12 track featuring Electrochemistry, Calculus, Algorithms, Contests, and Mock Interviews.', color: '#3F22D3', ill: 'flagship' },
];

async function seedIfEmpty() {
  await bootstrapAdmin();

  const existingClasses = await ClassModel.countDocuments();
  if (existingClasses > 0) {
    return { seeded: false, message: 'Database already initialized.' };
  }

  console.log('[SEED] Initializing Vashisth Academy Classes 1–12 and Subjects...');

  await AcademySetting.create({
    key: 'global',
    academyName: 'Vashisth Academy',
    tagline: 'Learn. Practice. Achieve.',
    logoUrl: '/logo.jpg',
    supportEmail: 'support@vashisthacademy.edu',
    defaultProvisionalVisible: true,
    gradingScale: DEFAULT_GRADING_SCALE,
  });

  for (const item of CLASS_CATALOG) {
    const cls = await ClassModel.create({
      number: item.number,
      name: `Class ${item.number}`,
      slug: `class-${item.number}`,
      levelBadge: item.level,
      description: item.desc,
      illustrationKey: item.ill,
      accentColor: item.color,
      faculty: [],
    });

    let subjTemplates;
    if (cls.number <= 5) {
      subjTemplates = [
        { name: 'Mathematics', code: `MATH-${cls.number}`, color: '#E5A413', icon: 'Calculator', desc: 'Foundational arithmetic and geometry.' },
        { name: 'Environmental Science', code: `EVS-${cls.number}`, color: '#10B981', icon: 'Leaf', desc: 'Science curiosity and observation.' },
        { name: 'English Literature', code: `ENG-${cls.number}`, color: '#3F22D3', icon: 'BookOpen', desc: 'Reading comprehension and writing.' },
      ];
    } else if (cls.number <= 10) {
      subjTemplates = [
        { name: 'Mathematics', code: `MATH-${cls.number}`, color: '#E5A413', icon: 'Sigma', desc: 'Algebra, geometry, and trigonometry.' },
        { name: 'Science & Lab', code: `SCI-${cls.number}`, color: '#F73918', icon: 'FlaskConical', desc: 'Physics, Chemistry, and Biology.' },
        { name: 'Computer Science', code: `CS-${cls.number}`, color: '#3F22D3', icon: 'Code2', desc: 'Algorithmic thinking and programming.' },
        { name: 'English & Communication', code: `ENG-${cls.number}`, color: '#0EA5E9', icon: 'BookOpen', desc: 'Analytical reading and writing.' },
      ];
    } else {
      subjTemplates = [
        { name: 'Mathematics', code: `MATH-${cls.number}`, color: '#E5A413', icon: 'Sigma', desc: 'Calculus, Matrices, Vectors, and Differential Equations.' },
        { name: 'Physics', code: `PHY-${cls.number}`, color: '#3F22D3', icon: 'Atom', desc: 'Electrostatics, Electromagnetism, Optics, and Modern Physics.' },
        { name: 'Chemistry', code: `CHEM-${cls.number}`, color: '#F73918', icon: 'FlaskConical', desc: 'Physical, Inorganic, and Organic Chemistry.' },
        { name: 'Computer Science (DSA)', code: `CS-${cls.number}`, color: '#10B981', icon: 'Cpu', desc: 'Data Structures, Algorithms, and SQL.' },
        { name: 'English Core', code: `ENG-${cls.number}`, color: '#0EA5E9', icon: 'BookOpen', desc: 'Academic writing and comprehension.' },
      ];
    }

    for (const t of subjTemplates) {
      await Subject.create({
        name: t.name,
        code: t.code,
        classId: cls._id,
        description: t.desc,
        icon: t.icon,
        color: t.color,
        teacherName: 'Vashisth Academy Faculty',
        credits: 4,
        attendanceCutoff: 75,
        provisionalScorecardVisible: true,
      });
    }
    await ClassModel.findByIdAndUpdate(cls._id, { subjectsCount: subjTemplates.length });
  }

  console.log('[SEED] Classes 1–12 and Subjects initialized cleanly (no demo content).');
  return { seeded: true };
}

if (require.main === module) {
  const { connectDatabase, disconnectDatabase } = require('../config/db');
  connectDatabase()
    .then(() => seedIfEmpty())
    .then((res) => {
      console.log(res);
      return disconnectDatabase();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { seedIfEmpty };
