const path = require('path');
const fs = require('fs');
const os = require('os');

function isDirWritable(dirPath) {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    fs.accessSync(dirPath, fs.constants.W_OK);
    const probe = path.join(dirPath, `.write-probe-${process.pid}-${Date.now()}`);
    fs.writeFileSync(probe, '');
    fs.unlinkSync(probe);
    return true;
  } catch (_err) {
    return false;
  }
}

function resolveDbPath() {
  const isServerless = Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.VERCEL_URL ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      __dirname.startsWith('/var/task') ||
      process.cwd().startsWith('/var/task')
  );

  const tmpFallback = path.join(process.platform === 'win32' ? os.tmpdir() : '/tmp', 'hospital.db');

  if (process.env.DB_PATH) {
    const customPath = path.resolve(process.cwd(), process.env.DB_PATH);
    if (isDirWritable(path.dirname(customPath))) {
      return customPath;
    }
    return tmpFallback;
  }

  if (isServerless) {
    return tmpFallback;
  }

  const localPath = path.join(__dirname, 'hospital.db');
  return isDirWritable(path.dirname(localPath)) ? localPath : tmpFallback;
}

const dbPath = resolveDbPath();
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

let driver = null;

try {
  // Built-in Node.js SQLite (Node 22.13+ / 24 / 26)
  const { DatabaseSync } = require('node:sqlite');
  const nativeDb = new DatabaseSync(dbPath);
  nativeDb.exec('PRAGMA foreign_keys = ON;');
  try {
    nativeDb.exec('PRAGMA journal_mode = WAL;');
  } catch (_walErr) {
    // Ignore WAL pragma error on ephemeral/overlay filesystems
  }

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
} catch (_nodeSqliteErr) {
  // Pure-JS/WASM SQLite fallback (works on all Node versions and serverless environments)
  const initSqlJs = require('sql.js');
  const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');

  let sqlDb = null;
  let sqlReadyPromise = null;

  async function getSqlDb() {
    if (sqlDb) return sqlDb;
    if (!sqlReadyPromise) {
      sqlReadyPromise = (async () => {
        const wasmBinary = fs.readFileSync(wasmPath);
        const SQL = await initSqlJs({ wasmBinary });
        if (fs.existsSync(dbPath)) {
          const fileBuffer = fs.readFileSync(dbPath);
          sqlDb = new SQL.Database(fileBuffer);
        } else {
          sqlDb = new SQL.Database();
        }
        sqlDb.exec('PRAGMA foreign_keys = ON;');
        return sqlDb;
      })();
    }
    return sqlReadyPromise;
  }

  function persistSqlDb(database) {
    const data = database.export();
    fs.writeFileSync(dbPath, Buffer.from(data));
  }

  function normalizeSqlError(err) {
    const msg = String((err && err.message) || '');
    if (msg.toLowerCase().includes('constraint')) {
      err.code = 'SQLITE_CONSTRAINT';
    }
    return err;
  }

  driver = {
    async run(sql, params = []) {
      const database = await getSqlDb();
      try {
        database.run(sql, params);
        const idRes = database.exec('SELECT last_insert_rowid() AS id');
        const lastID = idRes.length > 0 && idRes[0].values.length > 0 ? Number(idRes[0].values[0][0]) : 0;
        const changes = Number(database.getRowsModified());
        persistSqlDb(database);
        return { lastID, changes };
      } catch (err) {
        throw normalizeSqlError(err);
      }
    },
    async get(sql, params = []) {
      const database = await getSqlDb();
      const stmt = database.prepare(sql);
      try {
        stmt.bind(params);
        return stmt.step() ? stmt.getAsObject() : undefined;
      } finally {
        stmt.free();
      }
    },
    async all(sql, params = []) {
      const database = await getSqlDb();
      const stmt = database.prepare(sql);
      try {
        stmt.bind(params);
        const rows = [];
        while (stmt.step()) {
          rows.push(stmt.getAsObject());
        }
        return rows;
      } finally {
        stmt.free();
      }
    },
    async exec(sql) {
      const database = await getSqlDb();
      try {
        database.exec(sql);
        persistSqlDb(database);
      } catch (err) {
        throw normalizeSqlError(err);
      }
    },
    async close() {
      if (sqlDb) {
        persistSqlDb(sqlDb);
        sqlDb.close();
        sqlDb = null;
        sqlReadyPromise = null;
      }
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
