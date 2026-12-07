const { app } = require('../backend/server');
const { seedDatabase } = require('../backend/database/seed');

let initialized = false;
let initPromise = null;

async function ensureInitialized() {
  if (initialized) return;
  if (!initPromise) {
    initPromise = (async () => {
      try {
        await seedDatabase({ force: false });
        initialized = true;
      } catch (err) {
        initPromise = null;
        throw err;
      }
    })();
  }
  await initPromise;
}

module.exports = async (req, res) => {
  try {
    await ensureInitialized();
    return app(req, res);
  } catch (err) {
    console.error('Vercel handler error:', err);
    return res.status(500).json({
      error: err && err.message ? err.message : 'Server initialization failed.'
    });
  }
};
