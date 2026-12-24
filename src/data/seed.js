// Seed data for the in-memory store and MongoDB catalog.
// Dark stores serve a 3 km radius (SRS §2.4). Coordinates are around Paris.
import fs from "node:fs";

export const seedDarkStores = () => [
  { id: 1, name: "Dark Store - La Défense", address: "Parvis de La Défense, Puteaux", lat: 48.8918, lng: 2.2389, radiusKm: 3, isOpen: true },
  { id: 2, name: "Dark Store - Bastille", address: "Place de la Bastille, Paris 11e", lat: 48.8532, lng: 2.3692, radiusKm: 3, isOpen: true },
  { id: 3, name: "Dark Store - Montparnasse", address: "Bd du Montparnasse, Paris 14e", lat: 48.8422, lng: 2.3211, radiusKm: 3, isOpen: true }
];

export const seedProducts = () => [
  { id: 1, name: "Bananas (1 kg)", category: "Fruits & Vegetables", price: 1.99, unit: "1 kg", emoji: "🍌", imageUrl: "https://upload.wikimedia.org/wikipedia/commons/d/de/Bananavarieties.jpg" },
  { id: 2, name: "Gala Apples (6 pcs)", category: "Fruits & Vegetables", price: 2.79, unit: "6 pcs", emoji: "🍎", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fb/Gala_apples_on_cloth.jpg/500px-Gala_apples_on_cloth.jpg" },
  { id: 3, name: "Tomatoes (500 g)", category: "Fruits & Vegetables", price: 1.89, unit: "500 g", emoji: "🍅", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Tomato_je.jpg/500px-Tomato_je.jpg" },
  { id: 4, name: "Avocados (2 pcs)", category: "Fruits & Vegetables", price: 2.49, unit: "2 pcs", emoji: "🥑", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f2/Persea_americana_fruit_2.JPG/500px-Persea_americana_fruit_2.JPG" },
  { id: 5, name: "Whole Milk (1 L)", category: "Dairy & Eggs", price: 1.15, unit: "1 L", emoji: "🥛", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Glass_of_Milk_%2833657535532%29.jpg/500px-Glass_of_Milk_%2833657535532%29.jpg" },
  { id: 6, name: "Free-range Eggs (12)", category: "Dairy & Eggs", price: 3.49, unit: "12 pcs", emoji: "🥚", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6a/Eggs_in_carton.jpg/500px-Eggs_in_carton.jpg" },
  { id: 7, name: "Greek Yogurt (4 x 125 g)", category: "Dairy & Eggs", price: 2.29, unit: "4 x 125 g", emoji: "🥣", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b8/Joghurt.jpg/500px-Joghurt.jpg" },
  { id: 8, name: "Emmental Cheese (250 g)", category: "Dairy & Eggs", price: 2.99, unit: "250 g", emoji: "🧀", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Emmentaler_Premier_Cru.jpg/500px-Emmentaler_Premier_Cru.jpg" },
  { id: 9, name: "Baguette", category: "Bakery", price: 1.1, unit: "1 pc", emoji: "🥖", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/86/Baguettes%2C_Paris%2C_France_-_panoramio.jpg/500px-Baguettes%2C_Paris%2C_France_-_panoramio.jpg" },
  { id: 10, name: "Croissants (4 pcs)", category: "Bakery", price: 3.2, unit: "4 pcs", emoji: "🥐", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2a/Croissant-Petr_Kratochvil.jpg/500px-Croissant-Petr_Kratochvil.jpg" },
  { id: 11, name: "Basmati Rice (1 kg)", category: "Pantry", price: 2.95, unit: "1 kg", emoji: "🍚", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/07/Khyma_and_Basmati_rice.jpg/500px-Khyma_and_Basmati_rice.jpg" },
  { id: 12, name: "Penne Pasta (500 g)", category: "Pantry", price: 1.25, unit: "500 g", emoji: "🍝", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0b/Pennelisce_closeup.png/500px-Pennelisce_closeup.png" },
  { id: 13, name: "Olive Oil (500 ml)", category: "Pantry", price: 5.9, unit: "500 ml", emoji: "🫒", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0e/Oliven_V1.jpg/500px-Oliven_V1.jpg" },
  { id: 14, name: "Orange Juice (1 L)", category: "Beverages", price: 2.39, unit: "1 L", emoji: "🧃", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/05/Orangejuice.jpg/500px-Orangejuice.jpg" },
  { id: 15, name: "Sparkling Water (6 x 1 L)", category: "Beverages", price: 3.1, unit: "6 x 1 L", emoji: "💧", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ce/Water_Bottle_%2851308317077%29.jpg/500px-Water_Bottle_%2851308317077%29.jpg" },
  { id: 16, name: "Ground Coffee (250 g)", category: "Beverages", price: 4.6, unit: "250 g", emoji: "☕", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Roasted_coffee_beans.jpg/500px-Roasted_coffee_beans.jpg" },
  { id: 17, name: "Dark Chocolate (100 g)", category: "Snacks", price: 1.79, unit: "100 g", emoji: "🍫", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cd/Green_and_Black%27s_dark_chocolate_bar_2.jpg/500px-Green_and_Black%27s_dark_chocolate_bar_2.jpg" },
  { id: 18, name: "Salted Chips (150 g)", category: "Snacks", price: 1.99, unit: "150 g", emoji: "🥔", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/69/Potato-Chips.jpg/500px-Potato-Chips.jpg" },
  { id: 19, name: "Toilet Paper (6 rolls)", category: "Household", price: 3.99, unit: "6 rolls", emoji: "🧻", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Toiletpapier_%28Gobran111%29.jpg/500px-Toiletpapier_%28Gobran111%29.jpg" },
  { id: 20, name: "Dish Soap (500 ml)", category: "Household", price: 2.15, unit: "500 ml", emoji: "🧼", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Afwasmiddel.jpg/500px-Afwasmiddel.jpg" }
];

export const seedCustomers = () => [
  {
    id: 1,
    name: "Store Admin",
    email: "contact@josephrayar.me",
    passwordHash: "76db529240db9eeccd1e3322fd6e0db0:a1a7a765045fe22c1d9042d2f6390982644ddb3d65082d0c4a0fea4664caaeddc3782dd3909f048246a8f6ccd72e77bb413befe6dbcd3d9de788e69375e155cd",
    role: "admin",
    phone: "+33600000000",
    address: "Paris, France",
    createdAt: "2026-01-01T00:00:00.000Z"
  }
];

// One inventory row per (darkStore, product). lowStockThreshold drives low-stock alerts.
export const seedInventory = () => {
  const rows = [];
  let id = 1;
  for (const store of seedDarkStores()) {
    for (const product of seedProducts()) {
      // Deterministic but varied stock so each store looks different.
      const quantity = (product.id * 7 + store.id * 13) % 40;
      rows.push({ id: id++, darkStoreId: store.id, productId: product.id, quantity, lowStockThreshold: 5 });
    }
  }
  return rows;
};

/** Extended real French grocery catalog (~100 Lidl & Monoprix items per category). */
export const seedExtendedCatalog = () =>
  JSON.parse(fs.readFileSync(new URL("./catalog-extended.json", import.meta.url), "utf8"));
