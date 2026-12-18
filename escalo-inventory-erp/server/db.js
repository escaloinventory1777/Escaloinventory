import pg from "pg";
import bcrypt from "bcryptjs";
const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  console.warn("DATABASE_URL is missing. Add a PostgreSQL database and DATABASE_URL before running.");
}
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes("railway") || process.env.NODE_ENV === "production"
    ? { rejectUnauthorized: false } : false
});

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'staff',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS materials (
      id SERIAL PRIMARY KEY, name TEXT NOT NULL, unit TEXT NOT NULL DEFAULT 'pcs',
      stock NUMERIC(14,3) NOT NULL DEFAULT 0, reorder_level NUMERIC(14,3) NOT NULL DEFAULT 0,
      unit_cost NUMERIC(14,4) NOT NULL DEFAULT 0, created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY, name TEXT NOT NULL, sku TEXT UNIQUE NOT NULL,
      size_ml INTEGER NOT NULL DEFAULT 50, selling_price NUMERIC(14,2) NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS recipes (
      id SERIAL PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      material_id INTEGER NOT NULL REFERENCES materials(id), quantity NUMERIC(14,4) NOT NULL CHECK(quantity > 0),
      UNIQUE(product_id, material_id)
    );
    CREATE TABLE IF NOT EXISTS finished_stock (
      product_id INTEGER PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0)
    );
    CREATE TABLE IF NOT EXISTS productions (
      id SERIAL PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id),
      quantity INTEGER NOT NULL CHECK(quantity > 0), batch_no TEXT NOT NULL,
      produced_on DATE NOT NULL DEFAULT CURRENT_DATE, notes TEXT,
      created_by INTEGER REFERENCES users(id), created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS sales (
      id SERIAL PRIMARY KEY, invoice_no TEXT UNIQUE NOT NULL, customer TEXT NOT NULL,
      total NUMERIC(14,2) NOT NULL DEFAULT 0, sold_on DATE NOT NULL DEFAULT CURRENT_DATE,
      created_by INTEGER REFERENCES users(id), created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS sale_items (
      id SERIAL PRIMARY KEY, sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id), quantity INTEGER NOT NULL CHECK(quantity > 0),
      unit_price NUMERIC(14,2) NOT NULL
    );
    CREATE TABLE IF NOT EXISTS stock_movements (
      id SERIAL PRIMARY KEY, item_type TEXT NOT NULL, item_id INTEGER NOT NULL,
      movement_type TEXT NOT NULL, quantity NUMERIC(14,3) NOT NULL, reference TEXT,
      note TEXT, created_by INTEGER REFERENCES users(id), created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  const email = process.env.ADMIN_EMAIL || "admin@escaloinventory.local";
  const password = process.env.ADMIN_PASSWORD || "ChangeThisPassword123!";
  const name = process.env.ADMIN_NAME || "Escalo Administrator";
  const existing = await pool.query("SELECT id FROM users WHERE email=$1", [email]);
  if (!existing.rowCount) {
    const hash = await bcrypt.hash(password, 12);
    await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'admin')", [name,email,hash]);
    console.log(`Initial admin created: ${email}. Change the password after first login.`);
  }
}
