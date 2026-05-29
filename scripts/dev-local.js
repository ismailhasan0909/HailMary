/**
 * Local dev: uses MONGODB_URI from .env, else local mongod on 27017,
 * else in-memory MongoDB (first run may download a MongoDB binary).
 */
require("dotenv").config();
const mongoose = require("mongoose");

const LOCAL_URI = "mongodb://127.0.0.1:27017/shushthoai_dev";

async function tryConnect(uri) {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 2500 });
    await mongoose.disconnect();
    return true;
  } catch {
    return false;
  }
}

async function resolveMongoUri() {
  if (process.env.MONGODB_URI) return process.env.MONGODB_URI;

  if (await tryConnect(LOCAL_URI)) {
    // eslint-disable-next-line no-console
    console.log("[dev-local] Using local MongoDB:", LOCAL_URI);
    return LOCAL_URI;
  }

  const { MongoMemoryServer } = require("mongodb-memory-server");
  const mongod = await MongoMemoryServer.create();
  // eslint-disable-next-line no-console
  console.log("[dev-local] In-memory MongoDB ready (start local mongod to skip download next time)");
  return mongod.getUri();
}

async function main() {
  if (!process.env.MONGODB_URI) {
    process.env.MONGODB_URI = await resolveMongoUri();
  }

  if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = "dev-local-jwt-secret-replace-for-production";
    // eslint-disable-next-line no-console
    console.warn("[dev-local] Using default JWT_SECRET — set JWT_SECRET in .env for production");
  }

  if (!process.env.NODE_ENV) process.env.NODE_ENV = "development";

  require("../server.js");
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
