// A frozen serverless instance can have a live MongoClient but a stale
// Mongoose heartbeat. Recover the existing client, never rebuild its pool.
export function createDatabaseReadiness(connection, {timeoutMs = 15000, pingTimeoutMs = 5000} = {}) {
  let pending;
  return function ensureReady() {
    if (pending) return pending;
    if (connection.readyState === 1) return Promise.resolve();
    pending = (async () => {
      const client = connection.getClient();
      if (!client || !connection.db) throw new Error('Database client has not been initialized.');
      let timer, release;
      const check = () => { if (connection.readyState === 1) release(); };
      const ready = new Promise((resolve, reject) => {
        release = resolve;
        connection.on('connected', check);
        client.on('serverHeartbeatSucceeded', check);
        timer = setTimeout(() => reject(Object.assign(new Error('Database readiness timed out.'), {code: 'DATABASE_RECOVERING'})), timeoutMs);
        check();
      });
      try {
        const probe = (async () => {
          await client.connect();
          await connection.db.command({ping: 1}, {timeoutMS: pingTimeoutMs});
          check();
        })();
        await Promise.all([ready, probe]);
      } finally {
        clearTimeout(timer);
        connection.removeListener('connected', check);
        client.removeListener('serverHeartbeatSucceeded', check);
        release();
      }
    })().finally(() => { pending = undefined; });
    return pending;
  };
}
