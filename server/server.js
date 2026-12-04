const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');

const env = require('./config/env');
const { connectDatabase, disconnectDatabase } = require('./config/db');
const { seedIfEmpty } = require('./scripts/seedDatabase');
const { csrfProtection } = require('./middleware/csrf');
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { setSocketIO } = require('./services/notificationService');
const { COOKIE_NAME } = require('./middleware/auth');

const authRoutes = require('./routes/authRoutes');
const publicRoutes = require('./routes/publicRoutes');
const publicController = require('./controllers/publicController');
const studentRoutes = require('./routes/studentRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);

const CLIENT_URL_LIST = String(env.CLIENT_URL || '')
  .split(',')
  .map((u) => u.trim())
  .filter(Boolean);

const ALLOWED_ORIGINS = [
  ...CLIENT_URL_LIST,
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:4173',
];

const isAllowedOrigin = (origin, callback) => {
  if (!origin) return callback(null, true);
  if (ALLOWED_ORIGINS.includes(origin) || /\.vercel\.app$/i.test(origin)) {
    return callback(null, true);
  }
  return callback(new Error('Not allowed by CORS'));
};

const io = new Server(server, {
  cors: {
    origin: isAllowedOrigin,
    credentials: true,
  },
});

io.use((socket, next) => {
  try {
    let token = socket.handshake.auth?.token || '';
    if (!token) {
      const cookieHeader = socket.handshake.headers.cookie || '';
      const match = cookieHeader
        .split(';')
        .map((c) => c.trim())
        .find((c) => c.startsWith(`${COOKIE_NAME}=`));
      if (match) {
        token = decodeURIComponent(match.split('=')[1]);
      }
    }
    if (token) {
      const decoded = jwt.verify(token, env.JWT_SECRET);
      socket.userId = decoded.sub;
    }
  } catch {
    // Allow connection without user room if unauthenticated
  }
  next();
});

io.on('connection', (socket) => {
  if (socket.userId) {
    socket.join(`user:${socket.userId}`);
  }
});

setSocketIO(io);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin: isAllowedOrigin,
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));
app.use(cookieParser());
app.use((req, _res, next) => {
  if (/^\/(auth|public|classes|students|admin|health)(\/|$)/.test(req.url)) {
    req.url = `/api${req.url}`;
  }
  next();
});

const UPLOAD_DIR = process.env.VERCEL
  ? '/tmp/va-uploads'
  : path.resolve(__dirname, 'uploads');

app.use('/uploads', express.static(UPLOAD_DIR));

let initPromise = null;
async function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      await connectDatabase();
      await seedIfEmpty();
      await require('./models/Attendance').syncIndexes().catch(() => {});
    })();
  }
  return initPromise;
}

app.get('/', (_req, res) => {
  res.json({ success: true, service: 'vashisth-academy-api', status: 'ok', health: '/api/health' });
});

app.get('/api/health', (_req, res) => {
  const mongoose = require('mongoose');
  res.json({
    success: true,
    status: 'ok',
    service: 'vashisth-academy-api',
    dbReady: mongoose.connection.readyState === 1,
  });
});

app.use('/api', async (req, res, next) => {
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    initPromise = null;
    next(err);
  }
});

app.use('/api', apiLimiter, csrfProtection);

app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.get('/api/classes', publicController.getAllClasses);
app.get('/api/classes/:idOrSlug', publicController.getClassPublicDetail);
app.use('/api/students', studentRoutes);
app.use('/api/admin', adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

async function startServer() {
  await ensureInitialized();

  server.listen(env.PORT, () => {
    console.log(`[SERVER] Vashisth Academy API running on http://localhost:${env.PORT}`);
  });
}

async function gracefulShutdown(signal) {
  console.log(`[SERVER] Received ${signal}, shutting down cleanly...`);
  try {
    await disconnectDatabase();
  } catch {
    // ignore
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}

process.once('SIGINT', () => gracefulShutdown('SIGINT'));
process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.once('SIGUSR2', async () => {
  await disconnectDatabase().catch(() => {});
  process.kill(process.pid, 'SIGUSR2');
});

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[FATAL] Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = { app, server, startServer, ensureInitialized };
