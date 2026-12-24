import app from "./app.js";
import { connectToDb } from "./db/mongo.js";
import { ensureInventoryForProducts } from "./data/db.js";
import Product from "./models/product.model.js";

const PORT = Number(process.env.PORT) || 3000;

async function start() {
  await connectToDb();
  await Product.seedIfEmpty(); // load baseline + extended Lidl/Monoprix grocery catalog
  const allProducts = await Product.find().select("id").lean();
  ensureInventoryForProducts(allProducts.map((p) => p.id));
  app.listen(PORT, () => {
    console.log(`API running at http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error("[server] failed to start:", err.message);
  process.exit(1);
});
