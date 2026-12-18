import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool, initDb } from "./db.js";
import { requireAuth, requireAdmin } from "./auth.js";

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || "development-only-secret-change-me";
app.use(cors());
app.use(express.json({ limit: "1mb" }));

const asyncRoute = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);

app.get("/api/health", asyncRoute(async (_req,res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", app: "Escalo Inventory ERP" });
}));

app.post("/api/auth/login", asyncRoute(async (req,res) => {
  const { email, password } = req.body || {};
  const result = await pool.query("SELECT id,name,email,password_hash,role FROM users WHERE lower(email)=lower($1)", [email || ""]);
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(password || "", user.password_hash))) return res.status(401).json({ error: "Invalid email or password." });
  const token = jwt.sign({ id:user.id, name:user.name, email:user.email, role:user.role }, JWT_SECRET, { expiresIn:"12h" });
  res.json({ token, user:{ id:user.id,name:user.name,email:user.email,role:user.role } });
}));

app.get("/api/auth/me", requireAuth, (req,res) => res.json({ user:req.user }));
app.get("/api/users", requireAuth, requireAdmin, asyncRoute(async (_req,res) => {
  const r = await pool.query("SELECT id,name,email,role,created_at FROM users ORDER BY id");
  res.json(r.rows);
}));
app.post("/api/users", requireAuth, requireAdmin, asyncRoute(async (req,res) => {
  const {name,email,password,role="staff"} = req.body || {};
  if (!name || !email || !password || password.length < 10) return res.status(400).json({error:"Name, email and a password of at least 10 characters are required."});
  if (!["admin","staff","sales","production","store"].includes(role)) return res.status(400).json({error:"Invalid role."});
  const hash = await bcrypt.hash(password,12);
  const r = await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id,name,email,role",[name,email,hash,role]);
  res.status(201).json(r.rows[0]);
}));

app.get("/api/dashboard", requireAuth, asyncRoute(async (_req,res) => {
  const [m,p,sales,prod,low] = await Promise.all([
    pool.query("SELECT COUNT(*)::int AS count, COALESCE(SUM(stock*unit_cost),0)::numeric(14,2) AS value FROM materials"),
    pool.query("SELECT COUNT(*)::int AS count, COALESCE(SUM(fs.quantity),0)::int AS units FROM products p LEFT JOIN finished_stock fs ON fs.product_id=p.id"),
    pool.query("SELECT COUNT(*)::int AS count, COALESCE(SUM(total),0)::numeric(14,2) AS total FROM sales WHERE date_trunc('month',sold_on)=date_trunc('month',CURRENT_DATE)"),
    pool.query("SELECT COALESCE(SUM(quantity),0)::int AS units FROM productions WHERE date_trunc('month',produced_on)=date_trunc('month',CURRENT_DATE)"),
    pool.query("SELECT COUNT(*)::int AS count FROM materials WHERE stock<=reorder_level")
  ]);
  res.json({materials:m.rows[0],products:p.rows[0],sales:sales.rows[0],production:prod.rows[0],lowStock:low.rows[0].count});
}));

app.get("/api/materials", requireAuth, asyncRoute(async (_req,res) => {
  const r = await pool.query("SELECT * FROM materials ORDER BY name"); res.json(r.rows);
}));
app.post("/api/materials", requireAuth, asyncRoute(async (req,res) => {
  const {name,unit="pcs",stock=0,reorder_level=0,unit_cost=0}=req.body||{};
  if (!name?.trim()) return res.status(400).json({error:"Material name is required."});
  const r=await pool.query("INSERT INTO materials(name,unit,stock,reorder_level,unit_cost) VALUES($1,$2,$3,$4,$5) RETURNING *",[name.trim(),unit,stock,reorder_level,unit_cost]);
  if (Number(stock)!==0) await pool.query("INSERT INTO stock_movements(item_type,item_id,movement_type,quantity,reference,created_by) VALUES('material',$1,'opening',$2,'Opening balance',$3)",[r.rows[0].id,stock,req.user.id]);
  res.status(201).json(r.rows[0]);
}));
app.post("/api/materials/:id/adjust", requireAuth, asyncRoute(async (req,res) => {
  const {quantity,note="Stock adjustment"}=req.body||{};
  const q=Number(quantity);
  if (!Number.isFinite(q)||q===0) return res.status(400).json({error:"Enter a non-zero adjustment quantity. Use a negative number to reduce stock."});
  const c=await pool.connect();
  try {
    await c.query("BEGIN");
    const r=await c.query("UPDATE materials SET stock=stock+$1 WHERE id=$2 AND stock+$1>=0 RETURNING *",[q,req.params.id]);
    if (!r.rowCount) throw new Error("Material not found or adjustment would make stock negative.");
    await c.query("INSERT INTO stock_movements(item_type,item_id,movement_type,quantity,reference,note,created_by) VALUES('material',$1,'adjustment',$2,'Manual adjustment',$3,$4)",[req.params.id,q,note,req.user.id]);
    await c.query("COMMIT"); res.json(r.rows[0]);
  } catch(e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
}));

app.get("/api/products", requireAuth, asyncRoute(async (_req,res) => {
  const r=await pool.query(`SELECT p.*,COALESCE(fs.quantity,0)::int AS stock,
    COALESCE(json_agg(json_build_object('material_id',m.id,'material_name',m.name,'unit',m.unit,'quantity',r.quantity))
      FILTER(WHERE m.id IS NOT NULL),'[]') AS recipe
    FROM products p LEFT JOIN finished_stock fs ON fs.product_id=p.id
    LEFT JOIN recipes r ON r.product_id=p.id LEFT JOIN materials m ON m.id=r.material_id
    GROUP BY p.id,fs.quantity ORDER BY p.name`);
  res.json(r.rows);
}));
app.post("/api/products", requireAuth, asyncRoute(async (req,res) => {
  const {name,sku,size_ml=50,selling_price=0}=req.body||{};
  if(!name?.trim()||!sku?.trim()) return res.status(400).json({error:"Product name and SKU are required."});
  const c=await pool.connect();
  try {
    await c.query("BEGIN");
    const r=await c.query("INSERT INTO products(name,sku,size_ml,selling_price) VALUES($1,$2,$3,$4) RETURNING *",[name.trim(),sku.trim(),size_ml,selling_price]);
    await c.query("INSERT INTO finished_stock(product_id,quantity) VALUES($1,0)",[r.rows[0].id]);
    await c.query("COMMIT"); res.status(201).json({...r.rows[0],stock:0,recipe:[]});
  } catch(e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
}));
app.put("/api/products/:id/recipe", requireAuth, asyncRoute(async (req,res) => {
  const items=Array.isArray(req.body?.items)?req.body.items:[];
  const c=await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("DELETE FROM recipes WHERE product_id=$1",[req.params.id]);
    for(const item of items) {
      const q=Number(item.quantity);
      if(!item.material_id||!Number.isFinite(q)||q<=0) throw new Error("Each recipe line needs a material and quantity greater than zero.");
      await c.query("INSERT INTO recipes(product_id,material_id,quantity) VALUES($1,$2,$3)",[req.params.id,item.material_id,q]);
    }
    await c.query("COMMIT"); res.json({ok:true});
  } catch(e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
}));

app.post("/api/production", requireAuth, asyncRoute(async (req,res) => {
  const {product_id,quantity,batch_no,produced_on,notes=""}=req.body||{};
  const qty=Number(quantity);
  if(!product_id||!Number.isInteger(qty)||qty<=0||!batch_no?.trim()) return res.status(400).json({error:"Product, whole-number quantity and batch number are required."});
  const c=await pool.connect();
  try {
    await c.query("BEGIN");
    const recipe=await c.query("SELECT r.material_id,r.quantity,m.name,m.unit,m.stock FROM recipes r JOIN materials m ON m.id=r.material_id WHERE r.product_id=$1 FOR UPDATE OF m",[product_id]);
    if(!recipe.rowCount) throw new Error("This product has no recipe. Add its material recipe before recording production.");
    for(const line of recipe.rows) {
      const needed=Number(line.quantity)*qty;
      if(Number(line.stock)<needed) throw new Error(`Insufficient ${line.name}: need ${needed} ${line.unit}, available ${line.stock} ${line.unit}.`);
    }
    for(const line of recipe.rows) {
      const needed=Number(line.quantity)*qty;
      await c.query("UPDATE materials SET stock=stock-$1 WHERE id=$2",[needed,line.material_id]);
      await c.query("INSERT INTO stock_movements(item_type,item_id,movement_type,quantity,reference,note,created_by) VALUES('material',$1,'production_use',$2,$3,$4,$5)",[line.material_id,-needed,batch_no,`Used for production of product #${product_id}`,req.user.id]);
    }
    await c.query("INSERT INTO productions(product_id,quantity,batch_no,produced_on,notes,created_by) VALUES($1,$2,$3,COALESCE($4::date,CURRENT_DATE),$5,$6)",[product_id,qty,batch_no,produced_on||null,notes,req.user.id]);
    await c.query("UPDATE finished_stock SET quantity=quantity+$1 WHERE product_id=$2",[qty,product_id]);
    await c.query("COMMIT"); res.status(201).json({ok:true,message:"Production recorded. Recipe materials deducted and finished stock increased."});
  } catch(e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
}));
app.get("/api/production", requireAuth, asyncRoute(async (_req,res) => {
  const r=await pool.query("SELECT pr.*,p.name AS product_name,p.sku FROM productions pr JOIN products p ON p.id=pr.product_id ORDER BY pr.created_at DESC LIMIT 100"); res.json(r.rows);
}));

app.post("/api/sales", requireAuth, asyncRoute(async (req,res) => {
  const {customer,items}=req.body||{};
  if(!customer?.trim()||!Array.isArray(items)||!items.length) return res.status(400).json({error:"Customer and at least one sale item are required."});
  const c=await pool.connect();
  try {
    await c.query("BEGIN");
    let total=0, normalized=[];
    for(const item of items) {
      const q=Number(item.quantity);
      if(!Number.isInteger(q)||q<=0) throw new Error("Sale quantities must be positive whole numbers.");
      const p=await c.query("SELECT id,name,selling_price FROM products WHERE id=$1",[item.product_id]);
      if(!p.rowCount) throw new Error("Product not found.");
      const price=Number(item.unit_price ?? p.rows[0].selling_price);
      if(price<0||!Number.isFinite(price)) throw new Error("Invalid selling price.");
      normalized.push({id:p.rows[0].id,name:p.rows[0].name,quantity:q,price});
      total+=q*price;
    }
    for(const item of normalized) {
      const stock=await c.query("UPDATE finished_stock SET quantity=quantity-$1 WHERE product_id=$2 AND quantity >= $1 RETURNING quantity",[item.quantity,item.id]);
      if(!stock.rowCount) throw new Error(`Insufficient finished stock for ${item.name}.`);
    }
    const invoice=`ESC-${Date.now()}`;
    const sale=await c.query("INSERT INTO sales(invoice_no,customer,total,created_by) VALUES($1,$2,$3,$4) RETURNING *",[invoice,customer.trim(),total,req.user.id]);
    for(const item of normalized) await c.query("INSERT INTO sale_items(sale_id,product_id,quantity,unit_price) VALUES($1,$2,$3,$4)",[sale.rows[0].id,item.id,item.quantity,item.price]);
    await c.query("COMMIT"); res.status(201).json(sale.rows[0]);
  } catch(e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
}));
app.get("/api/sales", requireAuth, asyncRoute(async (_req,res) => {
  const r=await pool.query("SELECT s.*,COALESCE(json_agg(json_build_object('product_id',si.product_id,'product_name',p.name,'quantity',si.quantity,'unit_price',si.unit_price)) FILTER(WHERE si.id IS NOT NULL),'[]') AS items FROM sales s LEFT JOIN sale_items si ON si.sale_id=s.id LEFT JOIN products p ON p.id=si.product_id GROUP BY s.id ORDER BY s.created_at DESC LIMIT 100"); res.json(r.rows);
}));
app.get("/api/movements", requireAuth, asyncRoute(async (_req,res) => {
  const r=await pool.query("SELECT sm.*,m.name AS material_name FROM stock_movements sm LEFT JOIN materials m ON sm.item_type='material' AND m.id=sm.item_id ORDER BY sm.created_at DESC LIMIT 150"); res.json(r.rows);
}));

app.use((err,_req,res,_next) => {
  console.error(err);
  const status = err.code === "23505" ? 409 : 400;
  res.status(status).json({error: err.code === "23505" ? "That SKU or email already exists." : (err.message || "Unexpected server error.")});
});

const __dirname=path.dirname(fileURLToPath(import.meta.url));
const dist=path.resolve(__dirname,"../dist");
app.use(express.static(dist));
app.get("*",(req,res)=>res.sendFile(path.join(dist,"index.html")));
initDb().then(()=>app.listen(PORT,"0.0.0.0",()=>console.log(`Escalo ERP listening on ${PORT}`)))
  .catch(err=>{console.error("Database startup failed:",err);process.exit(1);});
