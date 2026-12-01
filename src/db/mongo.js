// MongoDB Atlas connection (Lab 7 §1.6).
// We connect through Mongoose (instead of the raw MongoClient shown in the lab handout)
// so that the Mongoose models share this single connection.
import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

/**
 * Connects to MongoDB.
 * @param {string} uri      connection string, defaults to MONGO_URI from .env
 * @param {object} options  mongoose options, e.g. { dbName: "sqgs_test" } in tests
 */
export async function connectToDb(uri = process.env.MONGO_URI, options = {}) {
  if (!uri) throw new Error("MONGO_URI is not set: copy .env.example to .env and paste your Atlas connection string");
  await mongoose.connect(uri, options);
  if (process.env.NODE_ENV !== "test") {
    console.log("Connected to MongoDB :", mongoose.connection.db.databaseName);
  }
  return mongoose.connection;
}

export async function disconnectFromDb() {
  await mongoose.disconnect();
}

export function getDb() {
  return mongoose.connection.db;
}
