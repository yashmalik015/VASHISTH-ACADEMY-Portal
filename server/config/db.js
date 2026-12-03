const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const env = require('./env');

let mongodInstance = null;
let cachedConnectPromise = null;

async function connectDatabase() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (cachedConnectPromise) {
    return cachedConnectPromise;
  }

  mongoose.set('strictQuery', true);

  if (env.MONGODB_URI) {
    cachedConnectPromise = (async () => {
      try {
        await mongoose.connect(env.MONGODB_URI, {
          serverSelectionTimeoutMS: 6000,
        });
        console.log(`[DB] Connected to external MongoDB`);
        return mongoose.connection;
      } catch (err) {
        cachedConnectPromise = null;
        console.error('[DB] Failed to connect to configured MONGODB_URI:', err.message);
        if (env.NODE_ENV === 'production' || process.env.VERCEL) {
          throw err;
        }
        console.warn(
          '[DB WARNING] Falling back to persistent local MongoDB because MONGODB_URI could not be reached (check Atlas IP whitelist).'
        );
        return null;
      }
    })();

    const conn = await cachedConnectPromise;
    if (conn) return conn;
  } else if (process.env.VERCEL) {
    throw new Error('MONGODB_URI is required on Vercel deployment.');
  }

  // Persistent local MongoDB via mongodb-memory-server using wiredTiger on disk (dev only)
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const dbPath = path.resolve(__dirname, '../.db-data');
  fs.mkdirSync(dbPath, { recursive: true });

  mongodInstance = await MongoMemoryServer.create({
    instance: {
      dbName: 'vashisth_academy',
      dbPath,
      storageEngine: 'wiredTiger',
    },
  });

  const uri = mongodInstance.getUri('vashisth_academy');
  await mongoose.connect(uri);
  console.log(`[DB] Connected to persistent local MongoDB (${dbPath})`);
  return mongoose.connection;
}

async function disconnectDatabase() {
  await mongoose.disconnect();
  if (mongodInstance) {
    await mongodInstance.stop();
    mongodInstance = null;
  }
}

module.exports = { connectDatabase, disconnectDatabase };
