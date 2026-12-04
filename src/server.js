import app from "./app.js";
import { connectToDb } from "./db/mongo.js";
import Picker from "./models/picker.model.js";
import { db } from "./data/db.js";
import Product from "./models/product.model.js";

const PORT = Number(process.env.PORT) || 3000;

async function start() {
  await connectToDb();
  await Product.seedIfEmpty(); // first run on a fresh Atlas cluster: load the 20 seed products
  await Picker.seedIfEmpty(db.darkStores); // first run: load the 6 seed pickers (2 per dark store)
  app.listen(PORT, () => {
    console.log(`API running at http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error("[server] failed to start:", err.message);
  process.exit(1);
});
