const path = require('path');
const fs = require('fs');
const os = require('os');

function resolvePostgresUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (process.env.POSTGRES_URL) return process.env.POSTGRES_URL;
  if (process.env.POSTGRES_URL_NON_POOLING) return process.env.POSTGRES_URL_NON_POOLING;

  const prefixedKey = Object.keys(process.env).find(
    (k) =>
      (k.endsWith('_DATABASE_URL') || k.endsWith('_POSTGRES_URL')) &&
      typeof process.env[k] === 'string' &&
      process.env[k].startsWith('postgres')
  );
  if (prefixedKey) return process.env[prefixedKey];

  const host = process.env.POSTGRES_HOST || process.env.PGHOST;
  const user = process.env.POSTGRES_USER || process.env.PGUSER;
  const password = process.env.POSTGRES_PASSWORD || process.env.PGPASSWORD;
  const database = process.env.POSTGRES_DATABASE || process.env.PGDATABASE;
  if (host && user && password && database) {
    return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}/${encodeURIComponent(database)}?sslmode=require`;
  }

  return '';
}

const postgresUrl = resolvePostgresUrl();
const isPostgres = Boolean(postgresUrl);

function convertPlaceholdersToPg(sql) {
  let out = '';
  let paramIndex = 1;
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "'";
        i += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
    } else if (ch === '?' && !inSingleQuote) {
      out += `$${paramIndex}`;
      paramIndex += 1;
    } else {
      out += ch;
    }
  }
  return out;
}

function splitSqlStatements(sql) {
  const statements = [];
  let current = '';
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      current += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        current += "'";
        i += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
    } else if (ch === ';' && !inSingleQuote) {
      if (current.trim()) statements.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

function normalizePgError(err) {
  if (err && ['23505', '23503', '23514', '23502'].includes(err.code)) {
    err.code = 'SQLITE_CONSTRAINT';
  }
  return err;
}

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

let driver = null;
let resolvedPath = null;

if (isPostgres) {
  const { neon } = require('@neondatabase/serverless');
  let sqlClient = null;

  function getSqlClient() {
    if (!sqlClient) {
      sqlClient = neon(postgresUrl, { fullResults: true });
    }
    return sqlClient;
  }

  driver = {
    async run(sql, params = []) {
      let pgSql = convertPlaceholdersToPg(sql).trim();
      const isInsert = /^INSERT\s+/i.test(pgSql) && !/\bRETURNING\b/i.test(pgSql);
      if (isInsert) {
        pgSql = `${pgSql.replace(/;+$/, '')} RETURNING id`;
      }
      try {
        const result = await getSqlClient().query(pgSql, params);
        const rows = result.rows || [];
        const lastID = rows[0] && rows[0].id !== undefined ? Number(rows[0].id) : 0;
        return { lastID, changes: Number(result.rowCount || 0) };
      } catch (err) {
        throw normalizePgError(err);
      }
    },
    async get(sql, params = []) {
      const pgSql = convertPlaceholdersToPg(sql);
      try {
        const result = await getSqlClient().query(pgSql, params);
        const rows = result.rows || [];
        return rows[0] ? { ...rows[0] } : undefined;
      } catch (err) {
        throw normalizePgError(err);
      }
    },
    async all(sql, params = []) {
      const pgSql = convertPlaceholdersToPg(sql);
      try {
        const result = await getSqlClient().query(pgSql, params);
        return (result.rows || []).map((r) => ({ ...r }));
      } catch (err) {
        throw normalizePgError(err);
      }
    },
    async exec(sql) {
      const statements = splitSqlStatements(sql);
      for (const stmt of statements) {
        try {
          await getSqlClient().query(stmt);
        } catch (err) {
          throw normalizePgError(err);
        }
      }
    },
    async close() {
      sqlClient = null;
    }
  };
} else {
  resolvedPath = resolveDbPath();
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

  try {
    // Built-in Node.js SQLite (Node 22.13+ / 24 / 26)
    const { DatabaseSync } = require('node:sqlite');
    const nativeDb = new DatabaseSync(resolvedPath);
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
    // Pure-JS/WASM SQLite fallback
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
          if (fs.existsSync(resolvedPath)) {
            const fileBuffer = fs.readFileSync(resolvedPath);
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
      fs.writeFileSync(resolvedPath, Buffer.from(data));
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
}

module.exports = {
  isPostgres,
  dbPath: resolvedPath,
  convertPlaceholdersToPg,
  run: driver.run,
  get: driver.get,
  all: driver.all,
  exec: driver.exec,
  close: driver.close
};
