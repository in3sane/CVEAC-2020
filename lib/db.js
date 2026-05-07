import { MongoClient } from 'mongodb';

const uri = process.env.MONGO_URL;
const dbName = process.env.DB_NAME || 'staypilot';

let cached = global.__mongo;
if (!cached) {
  cached = global.__mongo = { client: null, db: null };
}

export async function getDb() {
  if (cached.db) return cached.db;
  const client = new MongoClient(uri);
  await client.connect();
  cached.client = client;
  cached.db = client.db(dbName);
  return cached.db;
}
