const env = require('../config/env');
const ClassModel = require('../models/Class');
const Subject = require('../models/Subject');
const Course = require('../models/Course');
const Announcement = require('../models/Announcement');
const AcademySetting = require('../models/AcademySetting');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

exports.getPublicLandingData = asyncHandler(async (_req, res) => {
  const [classes, subjects, settings] = await Promise.all([
    ClassModel.find({ isActive: true }).sort({ number: 1 }).lean(),
    Subject.find({ isActive: true }).select('name code classId icon color teacherName').lean(),
    AcademySetting.findOne({ key: 'global' }).select('academyName tagline logoUrl').lean(),
  ]);

  const subjectsByClass = {};
  for (const subj of subjects) {
    const cid = subj.classId.toString();
    if (!subjectsByClass[cid]) subjectsByClass[cid] = [];
    subjectsByClass[cid].push(subj);
  }

  const enrichedClasses = classes.map((cls) => ({
    ...cls,
    subjects: subjectsByClass[cls._id.toString()] || [],
  }));

  res.json({
    success: true,
    settings: settings || {
      academyName: 'Vashisth Academy',
      tagline: 'Learn. Practice. Achieve.',
      logoUrl: '/logo.jpg',
    },
    googleAuthEnabled: Boolean(env.GOOGLE_CLIENT_ID),
    classes: enrichedClasses,
  });
});

exports.getAllClasses = asyncHandler(async (_req, res) => {
  const classes = await ClassModel.find({ isActive: true }).sort({ number: 1 }).lean();
  const subjects = await Subject.find({ isActive: true }).select('name code classId icon color').lean();

  const map = {};
  for (const s of subjects) {
    const k = s.classId.toString();
    if (!map[k]) map[k] = [];
    map[k].push(s);
  }

  res.json({
    success: true,
    classes: classes.map((c) => ({ ...c, subjects: map[c._id.toString()] || [] })),
  });
});

exports.getClassPublicDetail = asyncHandler(async (req, res) => {
  const { idOrSlug } = req.params;
  const query = /^[0-9a-fA-F]{24}$/.test(idOrSlug)
    ? { _id: idOrSlug }
    : /^\d+$/.test(idOrSlug)
      ? { number: Number(idOrSlug) }
      : { slug: idOrSlug.toLowerCase() };

  const cls = await ClassModel.findOne(query).lean();
  if (!cls) throw new ApiError(404, 'Class not found.');

  // Only expose public metadata (never restricted lectures, solutions, or private student data)
  const [subjects, courses, announcements] = await Promise.all([
    Subject.find({ classId: cls._id, isActive: true })
      .select('name code description icon color teacherName credits')
      .lean(),
    Course.find({ classId: cls._id, isPublished: true })
      .select('title code subjectId description instructorName startDate thumbnail featuredDark')
      .populate('subjectId', 'name code color')
      .lean(),
    Announcement.find({
      isPublished: true,
      $or: [{ scope: 'all' }, { scope: 'class', classId: cls._id }],
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('title message priority createdAt scope')
      .lean(),
  ]);

  res.json({
    success: true,
    classInfo: cls,
    subjects,
    courses,
    announcements,
  });
});
