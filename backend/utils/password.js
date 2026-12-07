let bcryptLib;

// Prefer pure-JS bcryptjs on Vercel serverless to avoid native addon ABI mismatches,
// while supporting native bcrypt locally when available.
if (process.env.VERCEL) {
  bcryptLib = require('bcryptjs');
} else {
  try {
    bcryptLib = require('bcrypt');
  } catch (_err) {
    bcryptLib = require('bcryptjs');
  }
}

module.exports = bcryptLib;
