const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { Server } = require('socket.io');

const env = require('./config/env');
const { connectDatabase, disconnectDatabase } = require('./config/db');
const { seedIfEmpty } = require('./scripts/seedDatabase');
const { csrfProtection } = require('./middleware/csrf');
const { apiLimiter } = require('./middleware/rateLimiter');
const { sanitizeInputMiddleware } = require('./middleware/validate');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { setSocketIO } = require('./services/notificationService');
const { COOKIE_NAME, verifyRequestToken } = require('./middleware/auth');

const authRoutes = require('./routes/authRoutes');
const publicRoutes = require('./routes/publicRoutes');
const publicController = require('./controllers/publicController');
const studentRoutes = require('./routes/studentRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
const server = http.createServer(app);
server.requestTimeout = 30000;
server.headersTimeout = 15000;

const CLIENT_URL_LIST = String(env.CLIENT_URL || '')
  .split(',')
  .map((u) => u.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const DEV_ORIGINS = env.IS_PRODUCTION
  ? []
  : ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:4173', 'http://127.0.0.1:5173'];

const ALLOWED_ORIGINS = Array.from(new Set([...CLIENT_URL_LIST, ...DEV_ORIGINS]));

const ORIGIN_PATTERNS = String(env.ALLOWED_ORIGIN_PATTERNS || '')
  .split(',')
  .map((p) => p.trim())
  .filter(Boolean)
  .map((p) => {
    try {
      return new RegExp(p, 'i');
    } catch {
      return null;
    }
  })
  .filter(Boolean);

const isOriginPermitted = (origin) => {
  if (!origin) return true;
  const cleanOrigin = origin.replace(/\/+$/, '');
  if (ALLOWED_ORIGINS.includes(cleanOrigin)) return true;
  return ORIGIN_PATTERNS.some((rx) => rx.test(cleanOrigin));
};

const isAllowedOrigin = (origin, callback) => {
  if (isOriginPermitted(origin)) {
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

io.use(async (socket, next) => {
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
    if (!token) {
      return next(new Error('Authentication required for realtime socket'));
    }
    const verified = await verifyRequestToken(token);
    socket.userId = verified.user._id.toString();
    socket.userRole = verified.user.role;
    next();
  } catch {
    next(new Error('Invalid or expired realtime session'));
  }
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
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: env.IS_PRODUCTION
      ? { maxAge: 31536000, includeSubDomains: true, preload: true }
      : false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://accounts.google.com', 'https://apis.google.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com', 'https://*.googleusercontent.com'],
        connectSrc: ["'self'", ...ALLOWED_ORIGINS, 'https://accounts.google.com', 'wss:', 'ws:'],
        frameSrc: ["'self'", 'https://accounts.google.com'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
  })
);

app.use(
  cors({
    origin: isAllowedOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    maxAge: 600,
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());
app.use(sanitizeInputMiddleware);

app.use((req, _res, next) => {
  if (/^\/(auth|public|classes|students|admin|health)(\/|$)/.test(req.url)) {
    req.url = `/api${req.url}`;
  }
  next();
});

const UPLOAD_DIR = process.env.VERCEL
  ? '/tmp/va-uploads'
  : path.resolve(__dirname, 'uploads');

app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  },
  express.static(UPLOAD_DIR, {
    index: false,
    dotfiles: 'deny',
    setHeaders: (res, filePath) => {
      const ext = path.extname(filePath).toLowerCase();
      if (!['.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp4', '.webm'].includes(ext)) {
        res.setHeader('Content-Disposition', 'attachment');
      }
    },
  })
);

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
    console.error('[FATAL] Failed to start server:', err?.message || err);
    process.exit(1);
  });
}

module.exports = { app, server, startServer, ensureInitialized, isOriginPermitted };
