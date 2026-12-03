const Notification = require('../models/Notification');
const User = require('../models/User');

let ioInstance = null;

function setSocketIO(io) {
  ioInstance = io;
}

function getSocketIO() {
  return ioInstance;
}

async function createNotification({ userId, title, message, type = 'system', link = '/student' }) {
  const notif = await Notification.create({
    userId,
    title,
    message,
    type,
    link,
  });

  if (ioInstance) {
    ioInstance.to(`user:${userId.toString()}`).emit('notification:new', notif);
  }
  return notif;
}

async function notifyClassOrAll({ classId = null, subjectId = null, title, message, type = 'announcement', link = '/student' }) {
  const filter = { role: 'student', isActive: true };
  if (classId) filter.classId = classId;
  if (subjectId) filter.enrolledSubjects = subjectId;

  const students = await User.find(filter).select('_id').lean();
  if (!students.length) return [];

  const docs = students.map((s) => ({
    userId: s._id,
    title,
    message,
    type,
    link,
  }));

  const created = await Notification.insertMany(docs);
  if (ioInstance) {
    for (const n of created) {
      ioInstance.to(`user:${n.userId.toString()}`).emit('notification:new', n);
    }
  }
  return created;
}

module.exports = {
  setSocketIO,
  getSocketIO,
  createNotification,
  notifyClassOrAll,
};
