require('dotenv').config();
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');

const { seedDatabase } = require('./database/seed');
const db = require('./database/db');
const authRoutes = require('./routes/authRoutes');
const patientRoutes = require('./routes/patientRoutes');
const doctorRoutes = require('./routes/doctorRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');
const adminRoutes = require('./routes/adminRoutes');
const doctorPortalRoutes = require('./routes/doctorPortalRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 3000;
const FRONTEND_DIR = path.resolve(__dirname, '..', 'frontend');

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

// Prevent browser/CDN caching on all dynamic API responses
app.use((req, res, next) => {
  const isStaticAsset =
    req.path === '/' ||
    /\.(html|css|js|png|svg|ico|json|webp|woff2?)$/i.test(req.path);
  if (!isStaticAsset) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
  }
  next();
});

// Serve static frontend files
app.use(express.static(FRONTEND_DIR));

// REST API Routes
app.use('/', authRoutes);
app.use('/', patientRoutes);
app.use('/', doctorRoutes);
app.use('/', appointmentRoutes);
app.use('/admin', adminRoutes);
app.use('/doctor', doctorPortalRoutes);

// Health check
app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'Maha Care Hospital Management API',
    database: db.isPostgres ? 'postgres' : 'sqlite',
    persistent_cloud_db: Boolean(db.isPostgres)
  });
});

// Database connection test endpoint
app.get('/test-db', async (_req, res) => {
  try {
    const row = await db.get('SELECT CURRENT_TIMESTAMP AS now');
    return res.status(200).json({
      message: db.isPostgres
        ? 'Neon connected successfully'
        : 'Local SQLite connected (connect Neon in Vercel Storage for cloud Postgres)',
      database: db.isPostgres ? 'postgres' : 'sqlite',
      time: row ? row.now : null
    });
  } catch (error) {
    console.error('Database connection test failed:', error);
    return res.status(500).json({
      message: 'Database connection failed'
    });
  }
});

// Serve index.html for root and /admin shortcut for Admin Portal
app.get('/', (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

app.get('/admin', (_req, res) => {
  res.redirect('/admin-login.html');
});

app.get('/doctor', (_req, res) => {
  res.redirect('/doctor-login.html');
});

app.use(notFoundHandler);
app.use(errorHandler);

async function startServer(port = PORT) {
  await seedDatabase({ force: false });
  return new Promise((resolve) => {
    const server = app.listen(port, () => {
      console.log(`Maha Care Hospital Management Server running on http://localhost:${port}`);
      resolve(server);
    });
  });
}

if (require.main === module) {
  (async () => {
    try {
      await startServer();
    } catch (err) {
      console.error('Failed to start server:', err);
      process.exit(1);
    }
  })();
}

module.exports = { app, startServer };
