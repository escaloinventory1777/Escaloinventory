import React, { useEffect, useMemo, useState } from "react";
import { LayoutDashboard, Package, FlaskConical, Factory, ShoppingCart, Users, LogOut, Plus, RefreshCw, Search, AlertTriangle, Boxes, Menu, X, Droplets, FileText, Settings, CheckCircle2 } from "lucide-react";

const money = n => new Intl.NumberFormat("en-AE",{style:"currency",currency:"AED",maximumFractionDigits:2}).format(Number(n||0));
const date = d => d ? new Date(d).toLocaleDateString() : "—";
const API="/api";
function App(){
  const [token,setToken]=useState(localStorage.getItem("escalo_token")||"");
  const [user,setUser]=useState(null), [page,setPage]=useState("Dashboard"), [busy,setBusy]=useState(false), [error,setError]=useState(""), [toast,setToast]=useState("");
  const [data,setData]=useState({dashboard:null,materials:[],products:[],production:[],sales:[],users:[]});
  const [login,setLogin]=useState({email:"",password:""});
  const [modal,setModal]=useState("");
  const [mobile,setMobile]=useState(false);
  const [search,setSearch]=useState("");
  const [form,setForm]=useState({});
  const headers=()=>({"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})});
  async function api(url,opts={}) {
    const r=await fetch(API+url,{...opts,headers:{...headers(),...(opts.headers||{})}});
    const body=await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(body.error||`Request failed (${r.status})`);
    return body;
  }
  async function refresh(){
    if(!token)return;
    const [dashboard,materials,products,production,sales]=await Promise.all([
      api("/dashboard"),api("/materials"),api("/products"),api("/production"),api("/sales")
    ]);
    setData(d=>({...d,dashboard,materials,products,production,sales}));
  }
  useEffect(()=>{if(token){api("/auth/me").then(x=>{setUser(x.user);return refresh()}).catch(()=>{localStorage.removeItem("escalo_token");setToken("");setUser(null)})}},[token]);
  async function signIn(e){e.preventDefault();setError("");setBusy(true);try{const x=await api("/auth/login",{method:"POST",body:JSON.stringify(login)});localStorage.setItem("escalo_token",x.token);setToken(x.token);setUser(x.user)}catch(e){setError(e.message)}finally{setBusy(false)}}
  function signOut(){localStorage.removeItem("escalo_token");setToken("");setUser(null);setData({dashboard:null,materials:[],products:[],production:[],sales:[],users:[]})}
  async function submitForm(e){
    e.preventDefault();setError("");setBusy(true);
    try{
      if(modal==="material") await api("/materials",{method:"POST",body:JSON.stringify(form)});
      if(modal==="product") await api("/products",{method:"POST",body:JSON.stringify(form)});
      if(modal==="production") await api("/production",{method:"POST",body:JSON.stringify(form)});
      if(modal==="sale") await api("/sales",{method:"POST",body:JSON.stringify({customer:form.customer,items:[{product_id:form.product_id,quantity:Number(form.quantity),unit_price:form.unit_price===""?undefined:Number(form.unit_price)}]})});
      if(modal==="user") await api("/users",{method:"POST",body:JSON.stringify(form)});
      setModal("");setForm({});setToast("Saved successfully.");await refresh();setTimeout(()=>setToast(""),3500);
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function saveRecipe(productId,items){
    try{await api(`/products/${productId}/recipe`,{method:"PUT",body:JSON.stringify({items})});setToast("Product recipe saved.");await refresh();setTimeout(()=>setToast(""),3000)}
    catch(e){setError(e.message)}
  }
  async function adjustMaterial(m){
    const raw=prompt(`Adjustment for ${m.name} (${m.unit}). Use positive to add, negative to reduce:`);
    if(raw===null)return;
    const q=Number(raw);if(!Number.isFinite(q)||q===0)return setError("Enter a valid non-zero number.");
    try{await api(`/materials/${m.id}/adjust`,{method:"POST",body:JSON.stringify({quantity:q})});await refresh();setToast("Stock adjusted.");setTimeout(()=>setToast(""),3000)}catch(e){setError(e.message)}
  }
  const nav=[
    ["Dashboard",LayoutDashboard],["Raw Materials",Package],["Products & Recipes",FlaskConical],
    ["Production",Factory],["Sales",ShoppingCart],...(user?.role==="admin"?[["Users",Users]]:[]),["Stock Movements",Boxes]
  ];
  if(!token||!user)return <div className="login-wrap"><div className="login-card"><div className="brand-mark">E</div><div className="eyebrow">ESCALO INVENTORY</div><h1>Perfume Manufacturing ERP</h1><p className="muted">Sign in to manage materials, production and sales.</p><form onSubmit={signIn} className="stack"><label>Email<input type="email" required value={login.email} onChange={e=>setLogin({...login,email:e.target.value})}/></label><label>Password<input type="password" required value={login.password} onChange={e=>setLogin({...login,password:e.target.value})}/></label>{error&&<div className="error">{error}</div>}<button className="primary wide" disabled={busy}>{busy?"Signing in…":"Sign in"}</button></form><p className="tiny muted">Initial administrator credentials are configured in Railway Variables.</p></div></div>;

  const title=page;
  const filtered=(arr,keys)=>arr.filter(x=>keys.some(k=>String(x[k]??"").toLowerCase().includes(search.toLowerCase())));
  return <div className="app-shell">
    <aside className={`sidebar ${mobile?"show":""}`}><div className="brand"><div className="brand-mark small">E</div><div><b>ESCALO</b><span>INVENTORY ERP</span></div><button className="icon-btn mobile-close" onClick={()=>setMobile(false)}><X/></button></div>
      <div className="workspace-label">WORKSPACE</div><nav>{nav.map(([n,Icon])=><button key={n} className={page===n?"nav-item active":"nav-item"} onClick={()=>{setPage(n);setMobile(false);setSearch("")}}><Icon size={18}/>{n}</button>)}</nav>
      <div className="sidebar-bottom"><div className="avatar">{user.name?.[0]?.toUpperCase()}</div><div className="user-info"><b>{user.name}</b><span>{user.role}</span></div><button className="icon-btn" title="Sign out" onClick={signOut}><LogOut size={17}/></button></div>
    </aside>
    <main className="main"><header className="topbar"><button className="icon-btn menu-btn" onClick={()=>setMobile(true)}><Menu/></button><div><span className="crumb">Workspace /</span> <b>{title}</b></div><div className="top-actions"><span className="currency">AED · UAE Dirham</span><button className="icon-btn" onClick={()=>refresh()} title="Refresh"><RefreshCw size={17}/></button></div></header>
      <div className="content"><div className="page-heading"><div><div className="eyebrow">ESCALO INVENTORY · PERFUME MANUFACTURING</div><h1>{title}</h1><p className="muted">{pageSubtitle(page)}</p></div><div className="heading-actions">{page==="Raw Materials"&&<button className="primary" onClick={()=>{setForm({unit:"pcs",stock:0,reorder_level:0,unit_cost:0});setModal("material")}}><Plus size={16}/> Add material</button>}{page==="Products & Recipes"&&<button className="primary" onClick={()=>{setForm({size_ml:50,selling_price:0});setModal("product")}}><Plus size={16}/> Add product</button>}{page==="Production"&&<button className="primary" onClick={()=>{setForm({quantity:1,produced_on:new Date().toISOString().slice(0,10)});setModal("production")}}><Plus size={16}/> Record production</button>}{page==="Sales"&&<button className="primary" onClick={()=>{setForm({quantity:1});setModal("sale")}}><Plus size={16}/> New sale</button>}{page==="Users"&&<button className="primary" onClick={()=>{setForm({role:"staff"});setModal("user")}}><Plus size={16}/> Add user</button>}</div></div>
      {error&&<div className="alert"><AlertTriangle size={17}/>{error}<button onClick={()=>setError("")}>Dismiss</button></div>}
      {toast&&<div className="success"><CheckCircle2 size={17}/>{toast}</div>}
      {page!=="Dashboard"&&<div className="toolbar"><div className="searchbox"><Search size={16}/><input placeholder="Search this page…" value={search} onChange={e=>setSearch(e.target.value)}/></div><span className="muted tiny">All amounts in AED</span></div>}
      {page==="Dashboard"&&<Dashboard data={data} setPage={setPage}/>}
      {page==="Raw Materials"&&<Materials rows={filtered(data.materials,["name","unit"])} adjust={adjustMaterial}/>}
      {page==="Products & Recipes"&&<Products rows={filtered(data.products,["name","sku"])} materials={data.materials} saveRecipe={saveRecipe}/>}
      {page==="Production"&&<Production rows={filtered(data.production,["product_name","batch_no","sku"])}/>}
      {page==="Sales"&&<Sales rows={filtered(data.sales,["invoice_no","customer"])}/>}
      {page==="Users"&&<UsersPage api={api}/>}
      {page==="Stock Movements"&&<Movements api={api}/>}
      <footer>© {new Date().getFullYear()} Escalo Inventory <span>·</span> Built for perfume manufacturing <span>·</span> 50ml default product size</footer>
      </div>
    </main>
    {modal&&<Modal title={modalTitle(modal)} close={()=>{setModal("");setError("")}}><form onSubmit={submitForm} className="form-grid">
      {modal==="material"&&<><label className="full">Material name<input required placeholder="e.g. Perfume oil - Oud" value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})}/></label><label>Unit<select value={form.unit||"pcs"} onChange={e=>setForm({...form,unit:e.target.value})}>{["ml","L","g","kg","pcs","roll","box"].map(x=><option>{x}</option>)}</select></label><label>Opening stock<input type="number" step="0.001" value={form.stock??0} onChange={e=>setForm({...form,stock:e.target.value})}/></label><label>Reorder level<input type="number" step="0.001" value={form.reorder_level??0} onChange={e=>setForm({...form,reorder_level:e.target.value})}/></label><label>Unit cost (AED)<input type="number" step="0.0001" value={form.unit_cost??0} onChange={e=>setForm({...form,unit_cost:e.target.value})}/></label></>}
      {modal==="product"&&<><label className="full">Product name<input required placeholder="e.g. Escalo Oud Royale" value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})}/></label><label>SKU<input required placeholder="ESC-50-001" value={form.sku||""} onChange={e=>setForm({...form,sku:e.target.value})}/></label><label>Size<select value={form.size_ml||50} onChange={e=>setForm({...form,size_ml:e.target.value})}><option value="50">50ml</option></select></label><label className="full">Selling price (AED)<input type="number" min="0" step="0.01" value={form.selling_price??0} onChange={e=>setForm({...form,selling_price:e.target.value})}/></label></>}
      {modal==="production"&&<><label className="full">Product<select required value={form.product_id||""} onChange={e=>setForm({...form,product_id:e.target.value})}><option value="">Select product</option>{data.products.map(p=><option value={p.id}>{p.name} · {p.sku}</option>)}</select></label><label>Quantity to produce<input type="number" min="1" step="1" required value={form.quantity??1} onChange={e=>setForm({...form,quantity:e.target.value})}/></label><label>Batch number<input required placeholder="e.g. ESC-2026-001" value={form.batch_no||""} onChange={e=>setForm({...form,batch_no:e.target.value})}/></label><label>Production date<input type="date" value={form.produced_on||""} onChange={e=>setForm({...form,produced_on:e.target.value})}/></label><label className="full">Notes<input value={form.notes||""} onChange={e=>setForm({...form,notes:e.target.value})}/></label><div className="hint full">Materials will be deducted automatically using the product recipe. Finished stock will increase by the production quantity.</div></>}
      {modal==="sale"&&<><label className="full">Customer<input required placeholder="Customer name" value={form.customer||""} onChange={e=>setForm({...form,customer:e.target.value})}/></label><label className="full">Product<select required value={form.product_id||""} onChange={e=>{const p=data.products.find(x=>String(x.id)===e.target.value);setForm({...form,product_id:e.target.value,unit_price:p?.selling_price??0})}}><option value="">Select product</option>{data.products.map(p=><option value={p.id}>{p.name} · available {p.stock}</option>)}</select></label><label>Quantity<input type="number" min="1" step="1" value={form.quantity??1} onChange={e=>setForm({...form,quantity:e.target.value})}/></label><label>Unit price (AED)<input type="number" min="0" step="0.01" value={form.unit_price??""} onChange={e=>setForm({...form,unit_price:e.target.value})}/></label></>}
      {modal==="user"&&<><label className="full">Full name<input required value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})}/></label><label>Email<input type="email" required value={form.email||""} onChange={e=>setForm({...form,email:e.target.value})}/></label><label>Temporary password<input type="password" minLength="10" required value={form.password||""} onChange={e=>setForm({...form,password:e.target.value})}/></label><label className="full">Role<select value={form.role||"staff"} onChange={e=>setForm({...form,role:e.target.value})}>{["staff","sales","production","store","admin"].map(x=><option value={x}>{x}</option>)}</select></label></>}
      {error&&<div className="error full">{error}</div>}<div className="form-actions full"><button type="button" className="secondary" onClick={()=>setModal("")}>Cancel</button><button className="primary" disabled={busy}>{busy?"Saving…":"Save"}</button></div>
    </form></Modal>}
  </div>;
}

function pageSubtitle(p){return ({Dashboard:"A clear view of your manufacturing, stock and sales.", "Raw Materials":"Track oils, alcohol, bottles, caps, labels and packaging.", "Products & Recipes":"Manage your 50ml perfumes and the bill of materials for each product.",Production:"Record batches and automatically consume recipe materials.",Sales:"Create invoices and deduct finished perfume stock.",Users:"Manage staff access and roles.","Stock Movements":"Audit trail of material stock additions and consumption."})[p]||""}
function Dashboard({data,setPage}){
 const d=data.dashboard||{};
 return <><div className="stats-grid"><Stat icon={Package} label="Raw material value" value={money(d.materials?.value)} foot={`${d.materials?.count||0} material types`}/><Stat icon={FlaskConical} label="Finished products" value={d.products?.units||0} foot={`${d.products?.count||0} product SKUs`}/><Stat icon={Factory} label="Units produced this month" value={d.production?.units||0} foot="Across all recorded batches"/><Stat icon={ShoppingCart} label="Sales this month" value={money(d.sales?.total)} foot={`${d.sales?.count||0} invoices`}/></div>
 <div className="dashboard-grid"><section className="panel"><div className="panel-head"><div><h3>Quick actions</h3><p className="muted tiny">Common tasks for your team</p></div></div><div className="quick-grid"><Quick icon={Package} label="Add material" onClick={()=>setPage("Raw Materials")}/><Quick icon={FlaskConical} label="Set up product" onClick={()=>setPage("Products & Recipes")}/><Quick icon={Factory} label="Record production" onClick={()=>setPage("Production")}/><Quick icon={ShoppingCart} label="Create sale" onClick={()=>setPage("Sales")}/></div></section>
 <section className="panel"><div className="panel-head"><div><h3>Inventory attention</h3><p className="muted tiny">Materials at or below reorder level</p></div><span className={d.lowStock?"pill warn":"pill good"}>{d.lowStock||0} alerts</span></div>{d.lowStock?<div className="empty"><AlertTriangle/>Review low stock in Raw Materials.</div>:<div className="empty"><CheckCircle2/>No low-stock alerts. Add materials and reorder levels to monitor stock.</div>}</section></div>
 <section className="panel welcome"><div><div className="eyebrow">WELCOME TO ESCALO</div><h2>Manufacture with clarity.</h2><p className="muted">Start by adding your raw materials, create a 50ml product, then define its recipe. Every production batch will deduct the exact recipe quantities automatically.</p><button className="secondary" onClick={()=>setPage("Products & Recipes")}>Set up your first product <span>→</span></button></div><div className="bottle-art"><div className="bottle-cap"></div><div className="bottle"><span>ESCALO</span><small>EAU DE PARFUM</small><i>50 ml</i></div></div></section></>;
}
function Stat({icon:Icon,label,value,foot}){return <div className="stat-card"><div className="stat-top"><span>{label}</span><Icon size={18}/></div><strong>{value}</strong><small>{foot}</small></div>}
function Quick({icon:Icon,label,onClick}){return <button className="quick" onClick={onClick}><span><Icon size={19}/></span><b>{label}</b><i>→</i></button>}
function Materials({rows,adjust}){return <div className="panel table-panel"><div className="panel-head"><div><h3>Raw material register</h3><p className="muted tiny">Current quantities and reorder thresholds</p></div></div><Table headers={["Material","On hand","Reorder at","Unit cost","Stock status","Action"]} empty="No raw materials yet. Add your first oil, alcohol, bottle or packaging material.">{rows.map(m=><tr key={m.id}><td><b>{m.name}</b></td><td>{Number(m.stock).toLocaleString()} {m.unit}</td><td>{Number(m.reorder_level).toLocaleString()} {m.unit}</td><td>{money(m.unit_cost)}</td><td><span className={Number(m.stock)<=Number(m.reorder_level)?"pill warn":"pill good"}>{Number(m.stock)<=Number(m.reorder_level)?"Reorder":"Healthy"}</span></td><td><button className="text-btn" onClick={()=>adjust(m)}>Adjust stock</button></td></tr>)}</Table></div>}
function Products({rows,materials,saveRecipe}){const [editing,setEditing]=useState(null),[items,setItems]=useState([]);function start(p){setEditing(p.id);setItems((p.recipe||[]).map(x=>({material_id:x.material_id,quantity:x.quantity})))}
 return <div className="panel table-panel"><div className="panel-head"><div><h3>Product catalogue</h3><p className="muted tiny">Each product needs a recipe before production can be recorded.</p></div></div><Table headers={["Product","SKU","Size","Selling price","Finished stock","Recipe"]} empty="No products yet. Add your first 50ml perfume.">{rows.map(p=><tr key={p.id}><td><b>{p.name}</b></td><td className="mono">{p.sku}</td><td>{p.size_ml}ml</td><td>{money(p.selling_price)}</td><td>{p.stock}</td><td><button className="text-btn" onClick={()=>start(p)}>{p.recipe?.length?`${p.recipe.length} materials · Edit`:"Set recipe"}</button></td></tr>)}</Table>
 {editing&&<div className="recipe-editor"><div className="panel-head"><div><h3>Product recipe</h3><p className="muted tiny">Quantities required to produce one unit of this perfume.</p></div><button className="icon-btn" onClick={()=>setEditing(null)}><X/></button></div>{items.map((it,i)=><div className="recipe-row" key={i}><select value={it.material_id} onChange={e=>setItems(items.map((x,j)=>j===i?{...x,material_id:Number(e.target.value)}:x))}><option value="">Choose material</option>{materials.map(m=><option value={m.id}>{m.name} ({m.unit})</option>)}</select><input type="number" min="0.0001" step="0.0001" value={it.quantity} onChange={e=>setItems(items.map((x,j)=>j===i?{...x,quantity:e.target.value}:x))}/><button className="icon-btn danger-text" onClick={()=>setItems(items.filter((_,j)=>j!==i))}><X size={16}/></button></div>)}<div className="recipe-actions"><button className="secondary" onClick={()=>setItems([...items,{material_id:"",quantity:0}])}><Plus size={15}/> Add material line</button><button className="primary" onClick={()=>saveRecipe(editing,items)}>Save recipe</button></div></div>}
 </div>}
function Production({rows}){return <div className="panel table-panel"><div className="panel-head"><div><h3>Production batches</h3><p className="muted tiny">Recorded manufacturing history</p></div></div><Table headers={["Date","Batch","Product","SKU","Quantity"]} empty="No production recorded yet. Add product recipes before recording your first batch.">{rows.map(r=><tr key={r.id}><td>{date(r.produced_on)}</td><td className="mono">{r.batch_no}</td><td><b>{r.product_name}</b></td><td>{r.sku}</td><td>{r.quantity}</td></tr>)}</Table></div>}
function Sales({rows}){return <div className="panel table-panel"><div className="panel-head"><div><h3>Sales invoices</h3><p className="muted tiny">Finished goods are deducted when a sale is recorded.</p></div></div><Table headers={["Date","Invoice","Customer","Items","Total"]} empty="No sales recorded yet. Record production first, then create your first sale.">{rows.map(s=><tr key={s.id}><td>{date(s.sold_on)}</td><td className="mono">{s.invoice_no}</td><td><b>{s.customer}</b></td><td>{(s.items||[]).map(i=>`${i.product_name} × ${i.quantity}`).join(", ")}</td><td><b>{money(s.total)}</b></td></tr>)}</Table></div>}
function Table({headers,children,empty}){const has=React.Children.count(children)>0;return <div className="table-scroll"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{has?children:<tr><td colSpan={headers.length}><div className="empty">{empty}</div></td></tr>}</tbody></table></div>}
function Modal({title,close,children}){return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><div className="modal"><div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={close}><X/></button></div>{children}</div></div>}
function modalTitle(m){return ({material:"Add raw material",product:"Add perfume product",production:"Record production batch",sale:"Create sales invoice",user:"Add team member"})[m]}
function UsersPage({api}){const [rows,setRows]=useState([]);useEffect(()=>{api("/users").then(setRows).catch(()=>{})},[]);return <div className="panel table-panel"><div className="panel-head"><div><h3>Team access</h3><p className="muted tiny">Only administrators can create new accounts.</p></div></div><Table headers={["Name","Email","Role","Created"]} empty="No team members found.">{rows.map(u=><tr key={u.id}><td><b>{u.name}</b></td><td>{u.email}</td><td><span className="pill">{u.role}</span></td><td>{date(u.created_at)}</td></tr>)}</Table></div>}
function Movements({api}){const [rows,setRows]=useState([]);useEffect(()=>{api("/movements").then(setRows).catch(()=>{})},[]);return <div className="panel table-panel"><div className="panel-head"><div><h3>Stock movement ledger</h3><p className="muted tiny">Opening balances, adjustments and production consumption.</p></div></div><Table headers={["Date","Material","Movement","Quantity","Reference","Note"]} empty="No stock movements recorded.">{rows.map(r=><tr key={r.id}><td>{date(r.created_at)}</td><td>{r.material_name||"—"}</td><td>{r.movement_type}</td><td className={Number(r.quantity)<0?"negative":"positive"}>{r.quantity}</td><td>{r.reference||"—"}</td><td>{r.note||"—"}</td></tr>)}</Table></div>}
export default App;
