import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import logo from "./assets/logo-textil-online-rosario.png";
import { Archive, ArrowLeft, Boxes, Check, CirclePlus, ClipboardList, Download, Package, Pencil, Printer, RefreshCw, Share2, Store, ShoppingCart, Trash2, Truck, X, BookOpen, Save } from "lucide-react";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const db = url && key ? createClient(url, key) : null;
const fmt = n => new Intl.NumberFormat("es-AR").format(Number(n || 0));
const money = n => n == null || n === "" ? "—" : new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:2}).format(Number(n));
const today = () => new Date().toISOString().slice(0,10);

export default function App(){
  const [collections,setCollections]=useState([]),[products,setProducts]=useState([]),[items,setItems]=useState([]),[buyers,setBuyers]=useState([]),[targets,setTargets]=useState([]),[bales,setBales]=useState([]),[lines,setLines]=useState([]);
  const [selectedId,setSelectedId]=useState(null),[tab,setTab]=useState("productos"),[historyType,setHistoryType]=useState("mercado_libre"),[historyBuyer,setHistoryBuyer]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [modal,setModal]=useState(null),[form,setForm]=useState({}),[catalogSearch,setCatalogSearch]=useState("");
  const selected=collections.find(c=>c.id===selectedId)||null;
  const load=useCallback(async(quiet=false)=>{
    if(!db){setLoading(false);return;} if(!quiet)setLoading(true);
    const names=["collections","products","collection_items","collection_buyers","collection_item_targets","bales","bale_items"];
    const rs=await Promise.all(names.map(t=>db.from(t).select("*").order("created_at",{ascending:true})));
    const bad=rs.find(x=>x.error); if(bad){setError(bad.error.message);}else{
      setCollections(rs[0].data||[]);setProducts(rs[1].data||[]);setItems(rs[2].data||[]);setBuyers(rs[3].data||[]);setTargets(rs[4].data||[]);setBales(rs[5].data||[]);setLines(rs[6].data||[]);setError("");
    } setLoading(false);
  },[]);
  useEffect(()=>{load();},[load]);
  useEffect(()=>{if(!db)return;const ch=db.channel("depo-live-v3").on("postgres_changes",{event:"*",schema:"public"},()=>load(true)).subscribe();return()=>db.removeChannel(ch);},[load]);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(""),2800);return()=>clearTimeout(t);},[notice]);
  const run=async fn=>{setBusy(true);try{const r=await fn();if(r?.error)throw r.error;await load(true);return true;}catch(e){setError(e.message||String(e));return false;}finally{setBusy(false);}};
  const currentBuyers=buyers.filter(b=>b.collection_id===selectedId);
  const currentBales=bales.filter(b=>b.collection_id===selectedId).map(b=>({...b, buyer:buyers.find(x=>x.id===b.buyer_id), lines:lines.filter(x=>x.bale_id===b.id).map(l=>({...l,product:products.find(p=>p.id===l.product_id)})).filter(l=>l.product)}));
  const currentItems=items.filter(i=>i.collection_id===selectedId).map(i=>{
    const p=products.find(x=>x.id===i.product_id);
    const relevantBales=currentBales.filter(b=>!selected?.type||selected.type!=="mayorista"||true);
    const packed=lines.filter(l=>l.product_id===i.product_id&&relevantBales.some(b=>b.id===l.bale_id)).reduce((s,l)=>s+Number(l.quantity||0),0);
    const itemTargets=targets.filter(t=>t.collection_item_id===i.id);
    const objective=selected?.type==="mayorista" ? itemTargets.reduce((s,t)=>s+Number(t.objective||0),0) : Number(i.objective||0);
    const baleCount=new Set(lines.filter(l=>l.product_id===i.product_id&&relevantBales.some(b=>b.id===l.bale_id)).map(l=>l.bale_id)).size;
    return {...i,product:p,objective,ready:packed,packed,baleCount,itemTargets};
  }).filter(i=>i.product).sort((a,b)=>a.product.name.localeCompare(b.product.name,"es"));
  const totals={objective:currentItems.reduce((s,i)=>s+i.objective,0),ready:currentItems.reduce((s,i)=>s+i.ready,0),bales:currentBales.length,products:currentItems.length};
  totals.percent=totals.objective?Math.round(totals.ready/totals.objective*100):0;
  const open=(kind,data={})=>{setForm(data);setModal(kind);};
  const close=()=>{setModal(null);setForm({});};
  const createCollection=()=>open("collection",{name:"",date:today(),type:"mercado_libre",buyerNames:"",templateId:""});
  const saveCollection=async e=>{
    e.preventDefault();
    if(!form.date)return;
    if(form.type==="mayorista"&&!form.name?.trim())return;
    const displayDate=new Date(`${form.date}T12:00:00`).toLocaleDateString("es-AR");
    const collectionName=form.type==="mercado_libre"?displayDate:form.name.trim();
    await run(async()=>{
      const {data,error}=await db.from("collections").insert({name:collectionName,collection_date:form.date,status:"activa",type:form.type}).select().single();if(error)return{error};
      if(form.type==="mayorista"){
        const template=collections.find(c=>c.id===form.templateId&&c.type==="mayorista");
        const names=template?buyers.filter(b=>b.collection_id===template.id).map(b=>b.name):(form.buyerNames||"").split(",").map(x=>x.trim()).filter(Boolean);
        const unique=[...new Set(names)];
        if(unique.length){const {error:e2}=await db.from("collection_buyers").insert(unique.map(name=>({collection_id:data.id,name})));if(e2)return{error:e2};}
      }
      setSelectedId(data.id);setTab("productos");close();setNotice("Colecta creada");return{};
    });
  };
  const addBuyer=()=>open("buyer",{name:""});
  const saveBuyer=async e=>{e.preventDefault();if(!form.name?.trim())return;await run(async()=>{const r=await db.from("collection_buyers").insert({collection_id:selectedId,name:form.name.trim()}).select().single();
    if(!r.error){
      const existing=items.filter(i=>i.collection_id===selectedId);
      if(existing.length){const z=await db.from("collection_item_targets").insert(existing.map(i=>({collection_item_id:i.id,buyer_id:r.data.id,objective:0})));if(z.error)return z;}
      close();setNotice("Comprador agregado");
    }return r;});};
  const saveProduct=async e=>{
    e.preventDefault();if(!form.name?.trim())return;
    await run(async()=>{
      let p=form.id?products.find(x=>x.id===form.id):products.find(x=>x.name.toLowerCase()===form.name.trim().toLowerCase());
      if(form.id){const r=await db.from("products").update({name:form.name.trim(),code:form.code?.trim()||null}).eq("id",form.id);if(r.error)return r;p={...p,name:form.name.trim(),code:form.code?.trim()||null};}
      else if(!p){const r=await db.from("products").insert({name:form.name.trim(),code:form.code?.trim()||null}).select().single();if(r.error)return r;p=r.data;}
      else if(form.code?.trim()||p.code){const r=await db.from("products").update({code:form.code?.trim()||null}).eq("id",p.id);if(r.error)return r;}
      if(form.addToCollection&&selectedId){
        const payload={collection_id:selectedId,product_id:p.id,objective:selected?.type==="mayorista"?0:Number(form.objective||0)};
        const r=await db.from("collection_items").upsert(payload,{onConflict:"collection_id,product_id"}).select().single();if(r.error)return r;
        if(selected?.type==="mayorista"){
          for(const b of currentBuyers){const q=Number(form[`buyer_${b.id}`]||0);const old=targets.find(t=>t.collection_item_id===r.data.id&&t.buyer_id===b.id);const z=old?await db.from("collection_item_targets").update({objective:q}).eq("id",old.id):await db.from("collection_item_targets").insert({collection_item_id:r.data.id,buyer_id:b.id,objective:q});if(z.error)return z;}
        }
      }
      close();setNotice(form.addToCollection?"Producto agregado al catálogo y a la colecta":"Producto agregado al catálogo");return{};
    });
  };
  const addToCollection=p=>open("objective",{product:p,objective:"0",...Object.fromEntries(currentBuyers.map(b=>[`buyer_${b.id}`,"0"]))});
  const saveObjective=async e=>{e.preventDefault();const p=form.product;if(!p)return;await run(async()=>{
    const r=await db.from("collection_items").upsert({collection_id:selectedId,product_id:p.id,objective:selected?.type==="mayorista"?0:Number(form.objective||0)},{onConflict:"collection_id,product_id"}).select().single();if(r.error)return r;
    if(selected?.type==="mayorista"){for(const b of currentBuyers){const q=Number(form[`buyer_${b.id}`]||0);const old=targets.find(t=>t.collection_item_id===r.data.id&&t.buyer_id===b.id);const z=old?await db.from("collection_item_targets").update({objective:q}).eq("id",old.id):await db.from("collection_item_targets").insert({collection_item_id:r.data.id,buyer_id:b.id,objective:q});if(z.error)return z;}}
    close();setNotice("Objetivo actualizado");return{};
  });};
  const nextBaleNumber=buyerId=>currentBales.filter(b=>selected?.type!=="mayorista"||b.buyer_id===buyerId).length+1;
  const emptyBaleEntry=()=>({product_id:"",quantity:"0",objective:"0"});
  const createBale=()=>{const buyerId=currentBuyers[0]?.id||"";open("bale",{name:`Bulto ${nextBaleNumber(buyerId)}`,buyer_id:buyerId,status:"abierto",entries:[emptyBaleEntry()]});};
  const saveBale=async e=>{
    e.preventDefault();
    if(selected?.type==="mayorista"&&!form.buyer_id)return;
    const entries=(form.entries||[]).filter(x=>x.product_id&&Number(x.quantity)>0);
    if(!entries.length){setError("Agregá al menos un producto y una cantidad al bulto.");return;}
    await run(async()=>{
      const baleName=form.name?.trim()||`Bulto ${nextBaleNumber(form.buyer_id)}`;
      const {data:bale,error}=await db.from("bales").insert({collection_id:selectedId,name:baleName,buyer_id:selected?.type==="mayorista"?form.buyer_id||null:null,status:"abierto"}).select().single();if(error)return{error};
      for(const entry of entries){
        const product=products.find(p=>p.id===entry.product_id);if(!product)continue;
        const existing=items.find(i=>i.collection_id===selectedId&&i.product_id===product.id);
        let itemId=existing?.id;
        if(!existing){const payload={collection_id:selectedId,product_id:product.id,objective:selected?.type==="mayorista"?0:Number(entry.objective||0)};const z=await db.from("collection_items").insert(payload).select().single();if(z.error)return z;itemId=z.data.id;
          if(selected?.type==="mayorista"){
            const otherBuyers=currentBuyers.filter(x=>x.id!==form.buyer_id);
            if(otherBuyers.length){const seed=await db.from("collection_item_targets").insert(otherBuyers.map(x=>({collection_item_id:itemId,buyer_id:x.id,objective:0})));if(seed.error)return seed;}
          }
        } else if(selected?.type!=="mayorista") {
          const z=await db.from("collection_items").update({objective:Number(entry.objective||0)}).eq("id",itemId);if(z.error)return z;
        }
        if(selected?.type==="mayorista"){
          const old=targets.find(t=>t.collection_item_id===itemId&&t.buyer_id===form.buyer_id);
          const objective=Number(entry.objective||0);
          const z=old?await db.from("collection_item_targets").update({objective}).eq("id",old.id):await db.from("collection_item_targets").insert({collection_item_id:itemId,buyer_id:form.buyer_id,objective});if(z.error)return z;
        }
        const q=Number(entry.quantity);
        const z=await db.from("bale_items").insert({bale_id:bale.id,product_id:product.id,quantity:q});if(z.error)return z;
      }
      close();setNotice("Bulto guardado con sus productos. Listo se actualizó.");return{};
    });
  };
  const openLine=b=>open("line",{bale:b,product_id:"",quantity:"0",objective:"0"});
  const saveLine=async e=>{e.preventDefault();const q=Number(form.quantity);if(!form.product_id||!Number.isFinite(q)||q<=0)return;await run(async()=>{
    const product=products.find(p=>p.id===form.product_id);if(!product)return{error:new Error("Seleccioná un producto válido.")};
    let item=items.find(i=>i.collection_id===selectedId&&i.product_id===product.id);
    if(!item){const z=await db.from("collection_items").insert({collection_id:selectedId,product_id:product.id,objective:selected?.type==="mayorista"?0:Number(form.objective||0)}).select().single();if(z.error)return z;item=z.data;}
    if(selected?.type==="mayorista"){
      const old=targets.find(t=>t.collection_item_id===item.id&&t.buyer_id===form.bale.buyer_id);
      if(!old){const z=await db.from("collection_item_targets").insert({collection_item_id:item.id,buyer_id:form.bale.buyer_id,objective:Number(form.objective||0)});if(z.error)return z;}
      else if(Number(form.objective||0)>0){const z=await db.from("collection_item_targets").update({objective:Number(form.objective)}).eq("id",old.id);if(z.error)return z;}
    }
    const prev=lines.find(l=>l.bale_id===form.bale.id&&l.product_id===form.product_id);
    const r=prev?await db.from("bale_items").update({quantity:Number(prev.quantity)+q}).eq("id",prev.id):await db.from("bale_items").insert({bale_id:form.bale.id,product_id:form.product_id,quantity:q});if(!r.error){close();setNotice("Unidades sumadas a Listo");}return r;
  });};
  const deleteBale=async b=>{if(!confirm(`¿Eliminar ${b.name} y todas sus unidades declaradas?`))return;await run(()=>db.from("bales").delete().eq("id",b.id));};
  const toggleBaleStatus=async b=>{await run(()=>db.from("bales").update({status:b.status==="finalizado"?"abierto":"finalizado"}).eq("id",b.id));};
  const finishCollection=()=>open("pricing",{});
  const savePricing=async e=>{e.preventDefault();await run(async()=>{
    for(const i of currentItems){const mode=form[`mode_${i.id}`]||"none";const unit=mode==="unit"?Number(form[`price_${i.id}`]||0):mode==="bale"?Number(form[`price_${i.id}`]||0):null;const units=mode==="bale"?Number(form[`units_${i.id}`]||0):null;
      const r=await db.from("collection_items").update({price_mode:mode,unit_price:unit,units_per_bale:units}).eq("id",i.id);if(r.error)return r;}
    const r=await db.from("collections").update({status:"finalizada"}).eq("id",selectedId);if(!r.error){close();setNotice("Colecta finalizada y precios guardados");}return r;
  });};
  const toggleStatus=()=>run(()=>db.from("collections").update({status:selected.status==="finalizada"?"activa":"finalizada"}).eq("id",selectedId));
  const removeCollection=async c=>{if(!confirm(`¿Eliminar la colecta "${c.name}"? El catálogo general no se modifica.`))return;await run(()=>db.from("collections").delete().eq("id",c.id));if(selectedId===c.id)setSelectedId(null);};
  const editCatalogProduct=p=>open("product",{id:p.id,name:p.name,code:p.code||"",addToCollection:false});
  const removeCatalogProduct=async p=>{if(!confirm(`¿Eliminar "${p.name}" del catálogo?`))return;await run(()=>db.from("products").delete().eq("id",p.id));};
  const share=async()=>{try{await navigator.clipboard.writeText(location.href);setNotice("Enlace copiado");}catch{setNotice("Copiá el enlace desde la barra del navegador");}};
  const exportCsv=()=>{
    const rows=[["Producto","Código","Objetivo","Listo","Bultos","Precio modo","Precio unitario","Unidades por bulto"]];
    currentItems.forEach(i=>rows.push([i.product.name,i.product.code||"",i.objective,i.ready,i.baleCount,i.price_mode||"",i.unit_price??"",i.units_per_bale??""]));
    const csv=rows.map(r=>r.map(v=>`"${String(v).replaceAll('"','""')}"`).join(";")).join("\n");
    const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"}),a=document.createElement("a"),u=URL.createObjectURL(blob);a.href=u;a.download=`${selected.name.replace(/[^a-z0-9-_]/gi,"_")}-informe.csv`;a.click();URL.revokeObjectURL(u);
  };
  const exportBuyerCsv=buyer=>{
    const summary=buyerSummary(buyer.id);
    const rows=[["Negocio",buyer.name],["Producto","Objetivo","Listo","Bultos","Precio unitario","Precio por bulto","Valor Listo"]];
    summary.items.forEach(i=>{const unit=priceFor(i),perBale=balePriceFor(i);rows.push([i.product.name,i.objective,i.ready,i.baleCount,unit??"",perBale??"",unit==null?"":unit*i.ready]);});
    const csv=rows.map(r=>r.map(v=>`"${String(v).replaceAll('"','""')}"`).join(";")).join("\n");
    const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"}),a=document.createElement("a"),u=URL.createObjectURL(blob);a.href=u;a.download=`${selected.name.replace(/[^a-z0-9-_]/gi,"_")}-${buyer.name.replace(/[^a-z0-9-_]/gi,"_")}-informe.csv`;a.click();URL.revokeObjectURL(u);
  };
  const buyerSummary=buyerId=>{
    const its=currentItems.map(i=>{const t=i.itemTargets.find(x=>x.buyer_id===buyerId);const ready=lines.filter(l=>l.product_id===i.product_id&&currentBales.some(b=>b.id===l.bale_id&&b.buyer_id===buyerId)).reduce((s,l)=>s+Number(l.quantity||0),0);return {...i,objective:Number(t?.objective||0),ready,baleCount:new Set(lines.filter(l=>l.product_id===i.product_id&&currentBales.some(b=>b.id===l.bale_id&&b.buyer_id===buyerId)).map(l=>l.bale_id)).size};});
    return {items:its,objective:its.reduce((s,i)=>s+i.objective,0),ready:its.reduce((s,i)=>s+i.ready,0),bales:currentBales.filter(b=>b.buyer_id===buyerId).length};
  };
  const priceFor=i=>i.price_mode==="unit"&&i.unit_price!=null?Number(i.unit_price):i.price_mode==="bale"&&i.unit_price!=null&&i.units_per_bale?Number(i.unit_price)/Number(i.units_per_bale):null;
  const balePriceFor=i=>i.price_mode==="bale"&&i.unit_price!=null?Number(i.unit_price):i.price_mode==="unit"&&i.unit_price!=null&&i.units_per_bale?Number(i.unit_price)*Number(i.units_per_bale):null;

  if(!db)return <div className="app-shell"><main className="panel"><h1>Configurá Supabase</h1><p>Completá VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env.</p></main></div>;
  const active=collections.filter(c=>c.status!=="finalizada"),finished=collections.filter(c=>c.status==="finalizada");
  const history=(historyType==="mercado_libre"?finished.filter(c=>c.type==="mercado_libre"):finished.filter(c=>c.type==="mayorista"));
  return <div className="app-shell">
    <header className="topbar"><div className="brand"><img className="brand-logo" src={logo} alt="Textil Online Rosario"/><div><strong>EL DEPO DEL LECHUGA</strong><span>CONTROL DE COLECTAS</span></div></div><div className="top-actions"><span className="live-dot"><i/> Sincronizado en vivo</span><button className="icon-btn" onClick={()=>load()}><RefreshCw size={17}/></button><button className="share-btn" onClick={share}><Share2 size={16}/> Compartir enlace</button></div></header>
    {error&&<div className="error-banner">Error: {error}<button onClick={()=>load()}>Reintentar</button></div>}{notice&&<div className="toast"><Check size={16}/>{notice}</div>}
    <main className="main">
    {!selected?<><div className="page-heading"><div><p className="eyebrow">GESTIÓN DEL DEPÓSITO</p><h1>Colectas</h1><p className="muted">Objetivos, embalaje y seguimiento compartido.</p></div><button className="primary-btn" onClick={createCollection}><CirclePlus size={17}/> Nueva colecta</button></div>
      <section className="panel"><div className="panel-heading"><div><h2>Activas</h2><p>Colectas en curso</p></div></div>{loading?"Cargando…":!active.length?<div className="empty-inline">No hay colectas activas.</div>:<div className="collection-grid">{active.map(c=><article className="collection-card" key={c.id}><div className="card-top"><span className="card-icon">{c.type==="mayorista"?<Store/>:<ShoppingCart/>}</span><span className="status active">Activa</span></div><h3>{c.name}</h3><p className="card-date">{c.type==="mayorista"?"Mayorista":"Mercado Libre"} · {c.collection_date||"Sin fecha"}</p><button className="primary-btn" onClick={()=>setSelectedId(c.id)}>Abrir colecta</button><button className="tiny-edit danger" onClick={()=>removeCollection(c)}><Trash2 size={14}/> Eliminar</button></article>)}</div>}</section>
      <section className="panel"><div className="panel-heading"><div><h2>Historial</h2><p>Separado por tipo de colecta.</p></div></div><div className="tabs"><button className={historyType==="mercado_libre"?"active":""} onClick={()=>{setHistoryType("mercado_libre");setHistoryBuyer("");}}>Mercado Libre</button><button className={historyType==="mayorista"?"active":""} onClick={()=>{setHistoryType("mayorista");setHistoryBuyer("");}}>Mayorista</button></div>{historyType==="mayorista"&&<div className="buyer-filter"><button className={!historyBuyer?"selected":""} onClick={()=>setHistoryBuyer("")}>Todos los compradores</button>{[...new Set(history.flatMap(c=>buyers.filter(b=>b.collection_id===c.id).map(b=>b.name)))].map(n=><button key={n} className={historyBuyer===n?"selected":""} onClick={()=>setHistoryBuyer(n)}>{n}</button>)}</div>}<div className="collection-grid">{history.filter(c=>!historyBuyer||buyers.some(b=>b.collection_id===c.id&&b.name===historyBuyer)).map(c=><article className="collection-card" key={c.id}><h3>{c.name}</h3><p className="card-date">{c.collection_date||"Sin fecha"} · {buyers.filter(b=>b.collection_id===c.id).map(b=>b.name).join(", ")}</p><button className="secondary-btn" onClick={()=>setSelectedId(c.id)}>Ver informe</button><button className="tiny-edit danger" onClick={()=>removeCollection(c)}><Trash2 size={14}/> Eliminar colecta</button></article>)}</div>{!history.length&&<div className="empty-inline">Todavía no hay colectas en este historial.</div>}</section>
      <section className="panel"><div className="panel-heading"><div><h2>Catálogo general</h2><p>Administrá productos independientemente de las colectas.</p></div><button className="primary-btn" onClick={()=>open("product",{name:"",code:"",addToCollection:false})}><CirclePlus size={16}/> Nuevo producto</button></div><input className="catalog-search" value={catalogSearch} onChange={e=>setCatalogSearch(e.target.value)} placeholder="Buscar por nombre o código…"/><div className="table-wrap"><table><thead><tr><th>Producto</th><th>Código</th><th></th></tr></thead><tbody>{products.filter(p=>`${p.name} ${p.code||""}`.toLowerCase().includes(catalogSearch.toLowerCase())).map(p=><tr key={p.id}><td>{p.name}</td><td>{p.code||"—"}</td><td><button className="tiny-edit" onClick={()=>editCatalogProduct(p)}><Pencil size={14}/></button><button className="tiny-edit danger" onClick={()=>removeCatalogProduct(p)}><Trash2 size={14}/></button></td></tr>)}</tbody></table></div></section>
    </>:<>
      <button className="back-link" onClick={()=>setSelectedId(null)}><ArrowLeft size={16}/> Todas las colectas</button>
      <div className="detail-heading"><div><p className="eyebrow">{selected.type==="mayorista"?"COLECTA MAYORISTA":"COLECTA MERCADO LIBRE"} · {selected.status}</p><h1>{selected.name}</h1><p className="muted">{selected.collection_date||"Sin fecha"}</p></div><div className="heading-actions"><button className="secondary-btn" onClick={selected.status==="finalizada"?toggleStatus:finishCollection}>{selected.status==="finalizada"?"Reabrir":"Finalizar"}</button></div></div>
      <section className="overview"><div className="overview-main"><div className="overview-label">PROGRESO DE LA COLECTA</div><div className="overview-number">{totals.percent}%</div><div className="progress-track large"><i style={{width:`${Math.min(100,totals.percent)}%`}}/></div><div className="overview-caption"><b>{fmt(totals.ready)} Listo</b><span>de {fmt(totals.objective)} Objetivo</span></div></div><div className="stat-box"><span>PRODUCTOS</span><strong>{totals.products}</strong></div><div className="stat-box"><span>BULTOS</span><strong>{totals.bales}</strong></div><div className="stat-box"><span>LISTO</span><strong>{fmt(totals.ready)}</strong></div></section>
      <nav className="tabs"><button className={tab==="productos"?"active":""} onClick={()=>setTab("productos")}><Package size={16}/> Productos</button><button className={tab==="bultos"?"active":""} onClick={()=>setTab("bultos")}><Boxes size={16}/> Bultos</button><button className={tab==="informe"?"active":""} onClick={()=>setTab("informe")}><Printer size={16}/> Informe</button></nav>
      {tab==="productos"&&<section className="panel"><div className="panel-heading"><div><h2>Productos y Objetivos</h2><p>Asigná objetivos generales o por comprador.</p></div><button className="primary-btn" onClick={()=>open("chooseProduct",{})}><CirclePlus size={16}/> Agregar del catálogo</button></div>{selected.type==="mayorista"&&<div className="buyer-filter">{currentBuyers.map(b=><span className="buyer-chip" key={b.id}>{b.name}</span>)}<button className="secondary-btn" onClick={addBuyer}>+ Comprador</button></div>}<div className="product-list">{currentItems.map(i=><article className="product-row" key={i.id}><div className="product-name"><div className="product-avatar">{i.product.name[0]}</div><div><strong>{i.product.name}</strong><span>{i.product.code||"Sin código"}</span></div></div><div className="product-metric"><span>OBJETIVO</span><strong>{fmt(i.objective)}</strong>{selected.type==="mayorista"&&<small className="objective-by-buyer">{currentBuyers.map(b=>{const t=i.itemTargets.find(x=>x.buyer_id===b.id);return <span key={b.id}>{b.name}: <b>{fmt(t?.objective||0)}</b></span>})}</small>}</div><div className="product-metric ready"><span>LISTO</span><strong>{fmt(i.ready)}</strong></div><div className="product-progress"><div className="progress-track"><i style={{width:`${Math.min(100,i.objective?i.ready/i.objective*100:0)}%`}}/></div></div><button className="tiny-edit" onClick={()=>addToCollection(i.product)}><Pencil size={14}/></button></article>)}</div><div className="helper-note">El catálogo general se conserva aunque se elimine una colecta.</div></section>}
      {tab==="bultos"&&<section className="panel"><div className="panel-heading"><div><h2>Armado de bultos</h2><p>Cada bulto pertenece a un solo comprador en colectas Mayoristas.</p></div><button className="primary-btn" onClick={createBale}><CirclePlus size={16}/> Nuevo bulto</button></div><div className="bale-grid">{currentBales.map(b=><article className="bale-card" key={b.id}><div className="bale-head"><div className="bale-icon"><Boxes size={18}/></div><div><strong>{b.name}</strong><span>{b.buyer?.name||"General"} · {b.lines.length} productos · {b.status||"abierto"}</span></div><div className="bale-tools"><button className="tiny-edit" onClick={()=>toggleBaleStatus(b)}>{b.status==="finalizado"?"Reabrir":"Finalizar"}</button><button className="tiny-edit danger" onClick={()=>deleteBale(b)}><Trash2 size={14}/></button></div></div>{b.lines.map(l=><div className="bale-line" key={l.id}><span>{l.product.name}</span><b>{fmt(l.quantity)}</b></div>)}<button className="add-bale-line" onClick={()=>openLine(b)}><CirclePlus size={15}/> Agregar producto</button></article>)}</div></section>}
      {tab==="informe"&&<section className="panel report-panel"><div className="panel-heading no-print"><div><h2>Resumen de la colecta</h2><p>Resumen general y detalle por comprador.</p></div><div className="panel-actions"><button className="secondary-btn" onClick={exportCsv}><Download size={16}/> CSV</button><button className="primary-btn" onClick={()=>window.print()}><Printer size={16}/> Imprimir</button></div></div><div className="report-summary"><div><span>OBJETIVO</span><b>{fmt(totals.objective)}</b></div><div><span>LISTO</span><b>{fmt(totals.ready)}</b></div><div><span>BULTOS</span><b>{fmt(totals.bales)}</b></div></div><h3>Resumen general</h3><ReportTable items={currentItems} priceFor={priceFor} balePriceFor={balePriceFor}/>{selected.type==="mayorista"&&currentBuyers.map(b=>{const s=buyerSummary(b.id);return <div className="buyer-report" key={b.id}><div className="buyer-report-heading"><h3>{b.name}</h3><button className="secondary-btn no-print" onClick={()=>exportBuyerCsv(b)}><Download size={15}/> Descargar informe de {b.name}</button></div><p>Objetivo: {fmt(s.objective)} · Listo: {fmt(s.ready)} · Bultos: {s.bales}</p><ReportTable items={s.items} priceFor={priceFor} balePriceFor={balePriceFor}/></div>})}<h3>Detalle de bultos</h3>{currentBales.map(b=><div className="report-bale" key={b.id}><strong>{b.name} · {b.buyer?.name||"General"}</strong><span>{b.lines.map(l=>`${l.product.name}: ${fmt(l.quantity)}`).join(" · ")}</span></div>)}</section>}
    </>}
    </main>
    <footer className="footer"><span>EL DEPO DEL LECHUGA · Control de colectas</span><span>Sincronización en tiempo real</span></footer>

    {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)close();}}><section className="bale-entry-modal" role="dialog" aria-modal="true">
      <div className="bale-entry-head"><div><p className="eyebrow">EL DEPO DEL LECHUGA</p><h2>{({collection:"Nueva colecta",buyer:"Nuevo comprador",product:"Producto de catálogo",objective:"Objetivo del producto",bale:"Nuevo bulto",line:"Agregar al bulto",pricing:"Configurar precios",chooseProduct:"Agregar producto"})[modal]}</h2></div><button className="modal-close" onClick={close}><X size={18}/></button></div>
      {modal==="collection"&&<form className="bale-entry-form" onSubmit={saveCollection}><span className="form-label">Tipo de colecta</span><div className="type-choice"><button type="button" className={form.type==="mercado_libre"?"selected":""} onClick={()=>setForm({...form,type:"mercado_libre"})}><ShoppingCart/>Mercado Libre</button><button type="button" className={form.type==="mayorista"?"selected":""} onClick={()=>setForm({...form,type:"mayorista"})}><Store/>Mayorista</button></div><label className="modal-field"><span>Fecha</span><input required type="date" value={form.date||""} onChange={e=>setForm({...form,date:e.target.value})}/></label>{form.type==="mercado_libre"?<p className="modal-hint">El título de la colecta será automáticamente la fecha seleccionada.</p>:<><label className="modal-field"><span>Nombre de la colecta</span><input required value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Ej.: CARREFOUR 25/12"/></label><label className="modal-field"><span>Reutilizar estructura de una colecta anterior (opcional)</span><select value={form.templateId||""} onChange={e=>{const c=collections.find(x=>x.id===e.target.value);setForm({...form,templateId:e.target.value,name:c?.name||form.name});}}><option value="">Crear compradores manualmente</option>{collections.filter(c=>c.type==="mayorista").map(c=><option key={c.id} value={c.id}>{c.name} · {c.collection_date||"sin fecha"}</option>)}</select><small>Se copiarán los nombres de los compradores / negocios.</small></label>{!form.templateId&&<label className="modal-field"><span>Compradores iniciales (separados por coma)</span><input value={form.buyerNames||""} onChange={e=>setForm({...form,buyerNames:e.target.value})} placeholder="Bosque, Avellaneda, Arijón"/></label>}</>}<Actions close={close} busy={busy}/></form>}
      {modal==="buyer"&&<form className="bale-entry-form" onSubmit={saveBuyer}><label className="modal-field"><span>Nombre del comprador / negocio</span><input required autoFocus value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})}/></label><Actions close={close} busy={busy}/></form>}
      {modal==="product"&&<form className="bale-entry-form" onSubmit={saveProduct}><label className="modal-field"><span>Nombre del producto</span><input required autoFocus value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})}/></label><label className="modal-field"><span>Código alfanumérico (opcional)</span><input value={form.code||""} onChange={e=>setForm({...form,code:e.target.value})} placeholder="Ej.: ALF-001"/></label>{selected&&<label className="check-row"><input type="checkbox" checked={!!form.addToCollection} onChange={e=>setForm({...form,addToCollection:e.target.checked})}/> Agregar también a esta colecta</label>}{form.addToCollection&&<label className="modal-field"><span>Objetivo</span><input type="number" min="0" value={form.objective||"0"} onChange={e=>setForm({...form,objective:e.target.value})}/></label>}{form.addToCollection&&selected?.type==="mayorista"&&currentBuyers.map(b=><label className="modal-field" key={b.id}><span>Objetivo · {b.name}</span><input type="number" min="0" value={form[`buyer_${b.id}`]||"0"} onChange={e=>setForm({...form,[`buyer_${b.id}`]:e.target.value})}/></label>)}<Actions close={close} busy={busy}/></form>}
      {modal==="chooseProduct"&&<div className="bale-entry-form"><label className="modal-field"><span>Producto del catálogo</span><select value={form.product_id||""} onChange={e=>setForm({...form,product_id:e.target.value})}><option value="">Seleccionar</option>{products.filter(p=>!currentItems.some(i=>i.product_id===p.id)).map(p=><option value={p.id} key={p.id}>{p.name} {p.code?`· ${p.code}`:""}</option>)}</select></label><button className="primary-btn" onClick={()=>{const p=products.find(x=>x.id===form.product_id);if(p){close();addToCollection(p);}}}>Continuar</button><button className="secondary-btn" onClick={()=>{close();open("product",{name:"",code:"",addToCollection:true});}}>Crear producto nuevo</button></div>}
      {modal==="objective"&&<form className="bale-entry-form" onSubmit={saveObjective}><strong>{form.product?.name}</strong>{selected?.type==="mayorista"?currentBuyers.map(b=><label className="modal-field" key={b.id}><span>Objetivo · {b.name}</span><input type="number" min="0" value={form[`buyer_${b.id}`]??"0"} onChange={e=>setForm({...form,[`buyer_${b.id}`]:e.target.value})}/></label>):<label className="modal-field"><span>Objetivo total</span><input type="number" min="0" value={form.objective||"0"} onChange={e=>setForm({...form,objective:e.target.value})}/></label>}<Actions close={close} busy={busy}/></form>}
      {modal==="bale"&&<form className="bale-entry-form" onSubmit={saveBale}><label className="modal-field"><span>Comprador / negocio</span>{selected?.type==="mayorista"?<select required value={form.buyer_id||""} onChange={e=>{const buyerId=e.target.value;const entries=(form.entries||[]).map(entry=>{const it=currentItems.find(x=>x.product_id===entry.product_id);const t=it?.itemTargets.find(x=>x.buyer_id===buyerId);return {...entry,objective:String(t?.objective||0)};});setForm({...form,buyer_id:buyerId,name:`Bulto ${nextBaleNumber(buyerId)}`,entries});}}><option value="">Seleccionar comprador</option>{currentBuyers.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select>:<span className="modal-hint">Mercado Libre</span>}</label><label className="modal-field"><span>Identificación del bulto</span><input value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})}/></label><div className="modal-section-title">Productos del bulto</div>{(form.entries||[]).map((entry,idx)=><div className="bale-draft-row" key={idx}><label className="modal-field"><span>Producto</span><select required value={entry.product_id} onChange={e=>{const v=[...(form.entries||[])];v[idx]={...v[idx],product_id:e.target.value};const it=currentItems.find(x=>x.product_id===e.target.value);if(it)v[idx].objective=String(selected?.type==="mayorista"?(it.itemTargets.find(t=>t.buyer_id===form.buyer_id)?.objective||0):it.objective);setForm({...form,entries:v});}}><option value="">Seleccionar producto</option>{products.filter(p=>p.id===entry.product_id||!(form.entries||[]).some((x,j)=>j!==idx&&x.product_id===p.id)).map(p=><option key={p.id} value={p.id}>{p.name}{p.code?` · ${p.code}`:""}</option>)}</select></label><label className="modal-field"><span>Objetivo {selected?.type==="mayorista"?"del negocio":"de la colecta"}</span><input type="number" min="0" value={entry.objective||"0"} onChange={e=>{const v=[...(form.entries||[])];v[idx]={...v[idx],objective:e.target.value};setForm({...form,entries:v});}}/></label><label className="modal-field"><span>Cantidad a embalar</span><input required type="number" min="0.01" step="any" value={entry.quantity||"0"} onChange={e=>{const v=[...(form.entries||[])];v[idx]={...v[idx],quantity:e.target.value};setForm({...form,entries:v});}}/></label><button type="button" className="tiny-edit danger" onClick={()=>setForm({...form,entries:form.entries.filter((_,i)=>i!==idx)})}><Trash2 size={14}/></button></div>)}<button type="button" className="secondary-btn" onClick={()=>setForm({...form,entries:[...(form.entries||[]),emptyBaleEntry()]})}><CirclePlus size={15}/> Añadir otro producto</button><p className="modal-hint">Si un producto todavía no aparece en Productos y Objetivos, al guardarlo acá se incorporará automáticamente al resumen y se declarará en este bulto.</p><Actions close={close} busy={busy} label="Guardar bulto y productos"/></form>}
      {modal==="line"&&<form className="bale-entry-form" onSubmit={saveLine}><p>Bulto: <strong>{form.bale?.name}</strong>{form.bale?.buyer&&` · ${form.bale.buyer.name}`}</p><label className="modal-field"><span>Producto (incluye los que aún no tienen Objetivo)</span><select required value={form.product_id||""} onChange={e=>{const i=currentItems.find(x=>x.product_id===e.target.value);const t=i?.itemTargets.find(x=>x.buyer_id===form.bale?.buyer_id);setForm({...form,product_id:e.target.value,objective:String(selected?.type==="mayorista"?(t?.objective||0):(i?.objective||0))});}}><option value="">Seleccionar producto del catálogo</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}{p.code?` · ${p.code}`:""}</option>)}</select></label><label className="modal-field"><span>Objetivo {selected?.type==="mayorista"?"del negocio":"de la colecta"}</span><input type="number" min="0" value={form.objective||"0"} onChange={e=>setForm({...form,objective:e.target.value})}/></label><label className="modal-field"><span>Cantidad a embalar</span><input required type="number" min="0.01" step="any" value={form.quantity||"0"} onChange={e=>setForm({...form,quantity:e.target.value})}/></label><Actions close={close} busy={busy}/></form>}
      {modal==="pricing"&&<form className="bale-entry-form" onSubmit={savePricing}><p>Configuración opcional de precios para el informe final.</p>{currentItems.map(i=><div className="price-config" key={i.id}><strong>{i.product.name}</strong><label className="modal-field"><span>Tipo de precio</span><select value={form[`mode_${i.id}`]||"none"} onChange={e=>setForm({...form,[`mode_${i.id}`]:e.target.value})}><option value="none">Sin precio</option><option value="unit">Precio unitario</option><option value="bale">Precio por bulto</option></select></label>{(form[`mode_${i.id}`]==="unit"||form[`mode_${i.id}`]==="bale")&&<label className="modal-field"><span>{form[`mode_${i.id}`]==="unit"?"Precio unitario ($)":"Precio por bulto ($)"}</span><input type="number" min="0" step="0.01" value={form[`price_${i.id}`]||""} onChange={e=>setForm({...form,[`price_${i.id}`]:e.target.value})}/></label>}{form[`mode_${i.id}`]==="bale"&&<label className="modal-field"><span>Unidades por bulto (opcional)</span><input type="number" min="1" step="1" value={form[`units_${i.id}`]||""} onChange={e=>setForm({...form,[`units_${i.id}`]:e.target.value})}/><small>Si se completa, se calcula un precio unitario estimado.</small></label>}</div>)}<Actions close={close} busy={busy} label="Guardar y finalizar"/></form>}
    </section></div>}
  </div>;
}
function Actions({close,busy,label="Guardar"}){return <div className="modal-actions"><button type="button" className="secondary-btn" onClick={close} disabled={busy}>Cancelar</button><button type="submit" className="primary-btn" disabled={busy}>{busy?"Guardando…":label}</button></div>}
function ReportTable({items,priceFor,balePriceFor}){return <div className="table-wrap"><table><thead><tr><th>Producto</th><th>Objetivo</th><th>Listo</th><th>Bultos</th><th>Precio unitario</th><th>Precio por bulto</th><th>Valor Listo</th></tr></thead><tbody>{items.map(i=>{const p=priceFor(i),bp=balePriceFor(i);return <tr key={i.id}><td>{i.product.name}</td><td>{fmt(i.objective)}</td><td>{fmt(i.ready)}</td><td>{fmt(i.baleCount)}</td><td>{p==null?"—":money(p)}</td><td>{bp==null?"—":money(bp)}</td><td>{p==null?"—":money(p*i.ready)}</td></tr>})}</tbody></table></div>}
