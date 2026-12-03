const mongoose = require('mongoose');
const XPTransaction = require('../models/XPTransaction');
const StudentProfile = require('../models/StudentProfile');
const Lecture = require('../models/Lecture');
const LectureProgress = require('../models/LectureProgress');

async function awardXP({ studentId, amount, sourceType, sourceId = null, description }) {
  if (!studentId || !amount || amount <= 0) {
    return { awarded: false, amount: 0 };
  }

  try {
    const tx = await XPTransaction.create({
      studentId,
      amount: Math.round(amount),
      sourceType,
      sourceId: sourceId ? new mongoose.Types.ObjectId(sourceId) : null,
      description,
    });

    const profile = await StudentProfile.findOneAndUpdate(
      { userId: studentId },
      { $inc: { totalXP: tx.amount } },
      { new: true }
    );

    return {
      awarded: true,
      amount: tx.amount,
      totalXP: profile ? profile.totalXP : tx.amount,
      transaction: tx,
    };
  } catch (err) {
    // Duplicate XP for same (studentId, sourceType, sourceId)
    if (err.code === 11000) {
      return { awarded: false, amount: 0, duplicate: true };
    }
    throw err;
  }
}

async function syncAttendedLectureRewards(studentId) {
  if (!studentId) return;
  const stale = await LectureProgress.find({
    studentId,
    attended: true,
    $or: [{ completed: false }, { xpAwarded: { $lte: 0 } }, { xpAwarded: null }],
  }).lean();
  if (!stale.length) return;

  const lectureIds = stale.map((p) => p.lectureId);
  const lectures = await Lecture.find({ _id: { $in: lectureIds } }).select('title xpReward subjectId').lean();
  const lecMap = new Map(lectures.map((l) => [l._id.toString(), l]));

  for (const p of stale) {
    const lec = lecMap.get(p.lectureId.toString());
    if (!lec) continue;
    const reward = Number(lec.xpReward) > 0 ? Number(lec.xpReward) : 30;
    const xpRes = await awardXP({
      studentId,
      amount: reward,
      sourceType: 'lecture',
      sourceId: lec._id,
      description: `Attended Lecture: ${lec.title}`,
    });

    let finalXp = p.xpAwarded || 0;
    if (xpRes.awarded) {
      finalXp = xpRes.amount;
    } else if (xpRes.duplicate) {
      const tx = await XPTransaction.findOne({ studentId, sourceType: 'lecture', sourceId: lec._id }).lean();
      if (tx) finalXp = tx.amount;
    }

    await LectureProgress.updateOne(
      { _id: p._id },
      {
        $set: {
          subjectId: p.subjectId || lec.subjectId,
          completed: true,
          completedAt: p.completedAt || new Date(),
          xpAwarded: finalXp,
        },
      }
    );
  }
}

module.exports = { awardXP, syncAttendedLectureRewards };
