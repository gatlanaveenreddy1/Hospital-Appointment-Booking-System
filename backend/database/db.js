const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

const defaultDbPath = process.env.VERCEL
  ? path.join('/tmp', 'hospital.db')
  : path.join(__dirname, 'hospital.db');
const dbPath = process.env.DB_PATH
  ? path.resolve(process.cwd(), process.env.DB_PATH)
  : defaultDbPath;

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const rawDb = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Failed to connect to SQLite database:', err.message);
  }
});

rawDb.serialize(() => {
  rawDb.run('PRAGMA foreign_keys = ON;');
  rawDb.run('PRAGMA journal_mode = WAL;');
});

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    rawDb.run(sql, params, function onRun(err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    rawDb.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    rawDb.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

function exec(sql) {
  return new Promise((resolve, reject) => {
    rawDb.exec(sql, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

function close() {
  return new Promise((resolve, reject) => {
    rawDb.close((err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

module.exports = {
  dbPath,
  rawDb,
  run,
  get,
  all,
  exec,
  close
};
