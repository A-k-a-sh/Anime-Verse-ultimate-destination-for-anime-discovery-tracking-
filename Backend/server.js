require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');

// Import routes
const authRoutes = require('./routes/authRoutes');
const animeRoutes = require('./routes/animeRoutes');
const characterRoutes = require('./routes/characterRoutes');
const mangaRoutes = require('./routes/mangaRoutes');
const watchlistRoutes = require('./routes/watchlistRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const commentRoutes = require('./routes/commentRoutes');
const pulseRoutes = require('./routes/pulseRoutes');

// Initialize express app
const app = express();

// Trust first proxy hop (e.g. Vercel / reverse proxy) for accurate client IP rate limiting
app.set('trust proxy', 1);

// Security middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: false,
}));

// CORS configuration - explicit origin allowlist (supports comma-separated FRONTEND_URL / ALLOWED_ORIGINS)
const configuredOrigins = [
  ...(process.env.FRONTEND_URL || '').split(','),
  ...(process.env.ALLOWED_ORIGINS || '').split(',')
]
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (process.env.NODE_ENV !== 'production') {
  configuredOrigins.push('http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173');
}

const allowedOriginSet = new Set(configuredOrigins);

app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests with no Origin header (e.g., curl, health checks, server-to-server)
    if (!origin) return callback(null, true);
    const normalized = origin.trim().replace(/\/+$/, '');
    if (allowedOriginSet.has(normalized)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  optionsSuccessStatus: 200,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept']
}));

// Rate limiting - separate limits for reads, writes, and auth
const shouldSkipApiLimit = (req) => {
  const path = req.path || '';
  const orig = req.originalUrl || '';
  return (
    path.startsWith('/auth/') ||
    path.startsWith('/manga/proxy-image') ||
    path.startsWith('/anime/proxy-stream') ||
    orig.startsWith('/api/auth/') ||
    orig.startsWith('/api/manga/proxy-image') ||
    orig.startsWith('/api/anime/proxy-stream')
  );
};

const readApiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 500, // Generous limit for GET reads (MongoDB-cached pages, browsing, refreshes)
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => shouldSkipApiLimit(req) || (req.method !== 'GET' && req.method !== 'HEAD')
});

const writeApiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 100, // Stricter limit for write/mutation requests
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => shouldSkipApiLimit(req) || req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS'
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 requests per 15 minutes for login/register
  message: 'Too many authentication attempts, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

const proxyLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 600, // Dedicated high limit for image/stream proxy endpoints
  message: 'Too many proxy requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/', readApiLimiter);
app.use('/api/', writeApiLimiter);
app.use('/api/manga/proxy-image', proxyLimiter);
app.use('/api/anime/proxy-stream', proxyLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// Body parser middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request timeout middleware - prevent hanging requests
app.use((req, res, next) => {
  // Set a timeout for all requests (20 seconds)
  req.setTimeout(20000, () => {
    console.error(`Request timeout: ${req.method} ${req.path}`)
    if (!res.headersSent) {
      res.status(408).json({
        success: false,
        message: 'Request timeout - please try again'
      });
    }
  });
  
  // Set response timeout
  res.setTimeout(20000, () => {
    console.error(`Response timeout: ${req.method} ${req.path}`);
  });
  
  next();
});

// Compression middleware
app.use(compression());

// Request logging (always enabled for debugging)
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Database connection middleware for Serverless
app.use(async (req, res, next) => {
  // Allow health check / to run independently and report connection status
  if (req.path === '/') {
    return next();
  }

  try {
    await connectDB();
    next();
  } catch (error) {
    console.error(`Database connection error on ${req.method} ${req.path}:`, error.message);
    return res.status(503).json({
      success: false,
      message: 'Database connection failed. Please verify MONGO_URI in Vercel settings and MongoDB Atlas Network Access (0.0.0.0/0).',
      error: error.message
    });
  }
});

// Health check route
app.get('/', async (req, res) => {
  let dbStatus = 'Disconnected';
  let dbHost = null;
  let dbError = null;

  try {
    const conn = await connectDB();
    dbStatus = 'Connected';
    dbHost = conn?.connection?.host || null;
  } catch (err) {
    dbStatus = 'Connection Failed';
    dbError = err.message;
  }

  res.json({
    success: true,
    message: 'AnimeVerse API is running',
    version: '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    mongodb: dbStatus,
    mongoHost: dbHost,
    mongoUriConfigured: Boolean(process.env.MONGO_URI),
    mongoUriType: process.env.MONGO_URI
      ? (process.env.MONGO_URI.startsWith('mongodb+srv') ? 'MongoDB Atlas' : 'Local / Direct')
      : 'Missing (Falling back to local default)',
    dbError: dbError,
    endpoints: {
      health: '/',
      auth: '/api/auth',
      anime: '/api/anime',
      characters: '/api/characters',
      manga: '/api/manga',
      watchlist: '/api/watchlist',
      reviews: '/api/reviews',
      comments: '/api/comments',
      pulses: '/api/pulses'
    },
    sampleEndpoints: {
      topAnime: '/api/anime/top',
      search: '/api/anime/search?q=naruto',
      register: '/api/auth/register (POST)',
      login: '/api/auth/login (POST)'
    }
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/anime', animeRoutes);
app.use('/api/characters', characterRoutes);
app.use('/api/manga', mangaRoutes);
app.use('/api/watchlist', watchlistRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/comments', commentRoutes);
app.use('/api/pulses', pulseRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found'
  });
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Start server (only in local development or standalone Node, not inside Vercel serverless bundling)
if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 5000;
  const server = app.listen(PORT, () => {
    console.log(`🚀 Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  });

  // Handle unhandled promise rejections
  process.on('unhandledRejection', (err) => {
    console.error(`❌ Unhandled Rejection: ${err.message}`);
    server.close(() => process.exit(1));
  });

  // Handle SIGTERM
  process.on('SIGTERM', () => {
    console.log('👋 SIGTERM received, shutting down gracefully');
    server.close(() => {
      console.log('💤 Process terminated');
    });
  });
}

module.exports = app;
