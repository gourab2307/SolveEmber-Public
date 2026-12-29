import mysql from 'mysql2/promise';
import { readFileSync } from 'node:fs';
import { config } from './env.js';

let pool;
let recycler;

export function databaseConnectionOptions(db) {
  return {
    host: db.host,
    port: db.port,
    database: db.name,
    user: db.user,
    password: db.password,
    ...(db.ssl ? { ssl: { rejectUnauthorized: true, verifyIdentity: true, minVersion: 'TLSv1.2', ...(db.sslCaPath ? { ca: readFileSync(db.sslCaPath, 'utf8') } : {}) } } : {}),
    connectTimeout: 5000,
    namedPlaceholders: false,
    multipleStatements: false,
  };
}

export function databasePoolOptions(db) {
  return { ...databaseConnectionOptions(db), waitForConnections: true,
    connectionLimit: db.connectionLimit, queueLimit: db.queueLimit };
}

// The clock starts when mysql2 creates a socket. Expired sockets are retired only
// before checkout or after the current query/transaction has finished.
export function createConnectionRecycler(databasePool, maxAgeMs, now = Date.now) {
  const createdAt = new WeakMap();
  databasePool.on('connection', connection => createdAt.set(connection, now()));
  const raw = connection => connection.connection ?? connection;
  const expired = connection => {
    const socket = raw(connection);
    if (!createdAt.has(socket)) createdAt.set(socket, now());
    return now() - createdAt.get(socket) >= maxAgeMs;
  };
  return {
    async acquire() {
      for (;;) {
        const connection = await databasePool.getConnection();
        if (!expired(connection)) return connection;
        connection.destroy();
      }
    },
    release(connection) {
      if (expired(connection)) connection.destroy();
      else connection.release();
    },
  };
}

export function getPool() {
  if (!pool) {
    const db = config.database;
    if (!db.name || !db.user || !db.password) {
      throw new Error('Database configuration is incomplete');
    }
    pool = mysql.createPool(databasePoolOptions(db));
    recycler = createConnectionRecycler(pool, db.connectionMaxAgeMs);
  }
  return pool;
}

export async function execute(sql, parameters = []) {
  getPool();
  const manager = recycler;
  const connection = await manager.acquire();
  try { return await connection.execute(sql, parameters); }
  finally { manager.release(connection); }
}

export async function withTransaction(work) {
  getPool();
  const manager = recycler;
  const connection = await manager.acquire();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error('Database rollback failed:', rollbackError.code ?? 'unknown');
    }
    throw error;
  } finally {
    manager.release(connection);
  }
}

export async function checkDatabase() {
  const [rows] = await execute('SELECT 1 AS ok');
  return rows[0]?.ok === 1;
}

export async function closePool() {
  if (pool) {
    const activePool = pool;
    pool = undefined;
    recycler = undefined;
    await activePool.end();
  }
}
