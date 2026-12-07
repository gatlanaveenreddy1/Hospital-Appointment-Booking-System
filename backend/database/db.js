const path = require('path');
const fs = require('fs');

const defaultDbPath = process.env.VERCEL
  ? path.join('/tmp', 'hospital.db')
  : path.join(__dirname, 'hospital.db');
const dbPath = process.env.DB_PATH
  ? path.resolve(process.cwd(), process.env.DB_PATH)
  : defaultDbPath;

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

let driver = null;

try {
  // Node 22.5+ / 24 / 26 built-in SQLite (zero native addon compilation on Vercel)
  const { DatabaseSync } = require('node:sqlite');
  const nativeDb = new DatabaseSync(dbPath);
  nativeDb.exec('PRAGMA foreign_keys = ON;');
  nativeDb.exec('PRAGMA journal_mode = WAL;');

  driver = {
    async run(sql, params = []) {
      const info = nativeDb.prepare(sql).run(...params);
      return {
        lastID: Number(info.lastInsertRowid),
        changes: Number(info.changes)
      };
    },
    async get(sql, params = []) {
      const row = nativeDb.prepare(sql).get(...params);
      return row ? { ...row } : undefined;
    },
    async all(sql, params = []) {
      const rows = nativeDb.prepare(sql).all(...params);
      return rows.map((r) => ({ ...r }));
    },
    async exec(sql) {
      nativeDb.exec(sql);
    },
    async close() {
      nativeDb.close();
    }
  };
} catch (_err) {
  // Fallback to sqlite3 npm package on older Node versions
  const sqlite3 = require('sqlite3').verbose();
  const rawDb = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('Failed to connect to SQLite database:', err.message);
    }
  });

  rawDb.serialize(() => {
    rawDb.run('PRAGMA foreign_keys = ON;');
    rawDb.run('PRAGMA journal_mode = WAL;');
  });

  driver = {
    run(sql, params = []) {
      return new Promise((resolve, reject) => {
        rawDb.run(sql, params, function onRun(err) {
          if (err) return reject(err);
          resolve({ lastID: this.lastID, changes: this.changes });
        });
      });
    },
    get(sql, params = []) {
      return new Promise((resolve, reject) => {
        rawDb.get(sql, params, (err, row) => {
          if (err) return reject(err);
          resolve(row);
        });
      });
    },
    all(sql, params = []) {
      return new Promise((resolve, reject) => {
        rawDb.all(sql, params, (err, rows) => {
          if (err) return reject(err);
          resolve(rows);
        });
      });
    },
    exec(sql) {
      return new Promise((resolve, reject) => {
        rawDb.exec(sql, (err) => {
          if (err) return reject(err);
          resolve();
        });
      });
    },
    close() {
      return new Promise((resolve, reject) => {
        rawDb.close((err) => {
          if (err) return reject(err);
          resolve();
        });
      });
    }
  };
}

module.exports = {
  dbPath,
  run: driver.run,
  get: driver.get,
  all: driver.all,
  exec: driver.exec,
  close: driver.close
};
