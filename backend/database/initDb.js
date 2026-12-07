const fs = require('fs');
const path = require('path');
const bcrypt = require('../utils/password');
const db = require('./db');

async function initializeSchema() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  await db.exec(schemaSql);

  // Safe migration for existing databases created before doctor login was added
  const doctorCols = await db.all('PRAGMA table_info(doctors)');
  const hasPasswordHash = doctorCols.some((col) => col.name === 'password_hash');
  if (!hasPasswordHash) {
    await db.exec("ALTER TABLE doctors ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''");
  }

  const doctorsMissingPassword = await db.all(
    "SELECT id FROM doctors WHERE password_hash IS NULL OR password_hash = ''"
  );
  if (doctorsMissingPassword.length > 0) {
    const defaultHash = await bcrypt.hash('Doctor@1234', 10);
    for (const doc of doctorsMissingPassword) {
      await db.run('UPDATE doctors SET password_hash = ? WHERE id = ?', [defaultHash, doc.id]);
    }
  }
}

module.exports = { initializeSchema };
