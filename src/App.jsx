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
  const [catalogType,setCatalogType]=useState("mercado_libre"),[confirmDialog,setConfirmDialog]=useState(null);
  const [labelRecipients,setLabelRecipients]=useState([]),[labelToPrint,setLabelToPrint]=useState(null);
  const selected=collections.find(c=>c.id===selectedId)||null;
  const load=useCallback(async(quiet=false)=>{
    if(!db){setLoading(false);return;} if(!quiet)setLoading(true);
    const names=["collections","products","collection_items","collection_buyers","collection_item_targets","bales","bale_items","label_recipients"];
    const rs=await Promise.all(names.map(t=>db.from(t).select("*").order("created_at",{ascending:true})));
    const bad=rs.find(x=>x.error); if(bad){setError(bad.error.message);}else{
      setCollections(rs[0].data||[]);setProducts(rs[1].data||[]);setItems(rs[2].data||[]);setBuyers(rs[3].data||[]);setTargets(rs[4].data||[]);setBales(rs[5].data||[]);setLines(rs[6].data||[]);setLabelRecipients(rs[7].data||[]);setError("");
    } setLoading(false);
  },[]);
  useEffect(()=>{load();},[load]);
  useEffect(()=>{if(!db)return;const ch=db.channel("textil-online-live-v7").on("postgres_changes",{event:"*",schema:"public"},()=>load(true)).subscribe();return()=>db.removeChannel(ch);},[load]);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(""),2800);return()=>clearTimeout(t);},[notice]);
  useEffect(()=>{
    if(!labelToPrint)return;
    document.body.classList.add("printing-label");
    const afterPrint=()=>{document.body.classList.remove("printing-label");setLabelToPrint(null);};
    window.addEventListener("afterprint",afterPrint);
    const timer=setTimeout(()=>window.print(),120);
    return()=>{clearTimeout(timer);window.removeEventListener("afterprint",afterPrint);document.body.classList.remove("printing-label");};
  },[labelToPrint]);
  const run=async fn=>{setBusy(true);try{const r=await fn();if(r?.error)throw r.error;await load(true);return true;}catch(e){setError(e.message||String(e));return false;}finally{setBusy(false);}};
  const currentBuyers=buyers.filter(b=>b.collection_id===selectedId);
  const activeCatalogType=selected?.type||catalogType;
  const channelProducts=products.filter(p=>(p.channel||"mercado_libre")===activeCatalogType);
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
  const objectiveWarning=(productId,proposedQuantity,buyerId=null,excludeBaleId=null,includeExcludedBale=false,objectiveOverride=null)=>{
    if(!productId||!selected)return null;
    const item=currentItems.find(x=>x.product_id===productId);
    const objective=objectiveOverride!==null?Number(objectiveOverride||0):selected.type==="mayorista"?Number(item?.itemTargets.find(t=>t.buyer_id===buyerId)?.objective||0):Number(item?.objective||0);
    if(objective<=0)return null;
    const alreadyPacked=lines.filter(l=>l.product_id===productId&&currentBales.some(b=>b.id===l.bale_id&&(!excludeBaleId||b.id!==excludeBaleId||includeExcludedBale)&&(selected.type!=="mayorista"||b.buyer_id===buyerId))).reduce((sum,l)=>sum+Number(l.quantity||0),0);
    const total=alreadyPacked+Number(proposedQuantity||0);
    return total>objective?{objective,total,excess:total-objective}:null;
  };
  const productIsOverObjective=i=>{
    if(i.ready>i.objective&&i.objective>0)return true;
    return selected?.type==="mayorista"&&currentBuyers.some(b=>{
      const target=Number(i.itemTargets.find(t=>t.buyer_id===b.id)?.objective||0);
      const packed=lines.filter(l=>l.product_id===i.product_id&&currentBales.some(x=>x.id===l.bale_id&&x.buyer_id===b.id)).reduce((sum,l)=>sum+Number(l.quantity||0),0);
      return target>0&&packed>target;
    });
  };
  totals.percent=totals.objective?Math.round(totals.ready/totals.objective*100):0;
  const open=(kind,data={})=>{setForm(data);setModal(kind);};
  const close=()=>{setModal(null);setForm({});};
  const requestConfirm=(title,message,onConfirm,confirmLabel="Confirmar")=>setConfirmDialog({title,message,onConfirm,confirmLabel});
  const acceptConfirm=async()=>{const action=confirmDialog?.onConfirm;setConfirmDialog(null);if(action)await action();};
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
    const channel=form.channel||selected?.type||catalogType;
    if(selected&&channel!==selected.type){setError("El producto debe pertenecer al catálogo de la colecta actual.");return;}
    await run(async()=>{
      let p=form.id?products.find(x=>x.id===form.id):products.find(x=>x.name.toLowerCase()===form.name.trim().toLowerCase()&&(x.channel||"mercado_libre")===channel);
      if(form.id){const r=await db.from("products").update({name:form.name.trim(),code:form.code?.trim()||null,channel}).eq("id",form.id);if(r.error)return r;p={...p,name:form.name.trim(),code:form.code?.trim()||null,channel};}
      else if(!p){const r=await db.from("products").insert({name:form.name.trim(),code:form.code?.trim()||null,channel}).select().single();if(r.error)return r;p=r.data;}
      else if((form.code?.trim()||null)!==(p.code||null)){const r=await db.from("products").update({code:form.code?.trim()||null}).eq("id",p.id);if(r.error)return r;}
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
  const emptyBaleEntry=()=>({product_id:"",quantity:"0",objective:"0",showNewProduct:false,newProductName:"",newProductCode:""});
  const createBale=()=>{const buyerId=currentBuyers[0]?.id||"";open("bale",{name:`Bulto ${nextBaleNumber(buyerId)}`,buyer_id:buyerId,status:"abierto",entries:[emptyBaleEntry()]});};
  const editBale=b=>open("bale",{id:b.id,name:b.name,buyer_id:b.buyer_id||"",status:b.status||"abierto",originalLineIds:b.lines.map(l=>l.id),entries:b.lines.map(l=>({line_id:l.id,product_id:l.product_id,quantity:String(l.quantity),objective:String(selected?.type==="mayorista"?(currentItems.find(i=>i.product_id===l.product_id)?.itemTargets.find(t=>t.buyer_id===b.buyer_id)?.objective||0):(currentItems.find(i=>i.product_id===l.product_id)?.objective||0)),showNewProduct:false,newProductName:"",newProductCode:""}))});
  const createProductForBale=async idx=>{
    const entry=form.entries?.[idx];
    if(!entry?.newProductName?.trim()){setError("Escribí el nombre del producto nuevo.");return;}
    if(selected?.type==="mayorista"&&!form.buyer_id){setError("Seleccioná primero el negocio del bulto.");return;}
    await run(async()=>{
      const channel=selected.type;
      let product=products.find(p=>p.name.trim().toLowerCase()===entry.newProductName.trim().toLowerCase()&&(p.channel||"mercado_libre")===channel);
      if(!product){
        const created=await db.from("products").insert({name:entry.newProductName.trim(),code:entry.newProductCode?.trim()||null,channel}).select().single();
        if(created.error)return created;
        product=created.data;
      }
      const itemResult=await db.from("collection_items").upsert({collection_id:selectedId,product_id:product.id,objective:channel==="mayorista"?0:Number(entry.objective||0)},{onConflict:"collection_id,product_id"}).select().single();
      if(itemResult.error)return itemResult;
      if(channel==="mayorista"){
        for(const buyer of currentBuyers){
          const existing=targets.find(t=>t.collection_item_id===itemResult.data.id&&t.buyer_id===buyer.id);
          const value=buyer.id===form.buyer_id?Number(entry.objective||0):0;
          const saved=existing?(buyer.id===form.buyer_id?await db.from("collection_item_targets").update({objective:value}).eq("id",existing.id):null):await db.from("collection_item_targets").insert({collection_item_id:itemResult.data.id,buyer_id:buyer.id,objective:value});
          if(saved?.error)return saved;
        }
      }
      setProducts(prev=>prev.some(p=>p.id===product.id)?prev:[...prev,product]);
      setForm(prev=>({...prev,entries:prev.entries.map((x,i)=>i===idx?{...x,product_id:product.id,showNewProduct:false,newProductName:"",newProductCode:""}:x)}));
      setNotice("Producto creado en el catálogo y agregado a la colecta");
      return{};
    });
  };
  const saveBale=async e=>{
    e.preventDefault();
    if(selected?.type==="mayorista"&&!form.buyer_id)return;
    const entries=(form.entries||[]).filter(x=>x.product_id&&Number(x.quantity)>0);
    if(!entries.length){setError("Agregá al menos un producto y una cantidad al bulto.");return;}
    await run(async()=>{
      const baleName=form.name?.trim()||`Bulto ${nextBaleNumber(form.buyer_id)}`;
      const payload={collection_id:selectedId,name:baleName,buyer_id:selected?.type==="mayorista"?form.buyer_id||null:null,status:form.status||"abierto"};
      let bale;
      if(form.id){const updated=await db.from("bales").update(payload).eq("id",form.id).select().single();if(updated.error)return updated;bale=updated.data;}
      else {const created=await db.from("bales").insert(payload).select().single();if(created.error)return created;bale=created.data;}
      const retainedLineIds=[];
      for(const entry of entries){
        const product=products.find(p=>p.id===entry.product_id)||(form.newlyCreatedProducts||[]).find(p=>p.id===entry.product_id);
        if(!product)return{error:new Error("No se encontró uno de los productos seleccionados. Actualizá la página e intentá nuevamente.")};
        const existing=items.find(i=>i.collection_id===selectedId&&i.product_id===product.id);
        let itemId=existing?.id;
        if(!itemId){
          const added=await db.from("collection_items").insert({collection_id:selectedId,product_id:product.id,objective:selected?.type==="mayorista"?0:Number(entry.objective||0)}).select().single();
          if(added.error)return added;itemId=added.data.id;
        }else if(selected?.type!=="mayorista"){
          const updated=await db.from("collection_items").update({objective:Number(entry.objective||0)}).eq("id",itemId);if(updated.error)return updated;
        }
        if(selected?.type==="mayorista"){
          for(const buyer of currentBuyers){
            const old=targets.find(t=>t.collection_item_id===itemId&&t.buyer_id===buyer.id);
            const objective=buyer.id===form.buyer_id?Number(entry.objective||0):Number(old?.objective||0);
            const saved=old?(buyer.id===form.buyer_id?await db.from("collection_item_targets").update({objective}).eq("id",old.id):null):await db.from("collection_item_targets").insert({collection_item_id:itemId,buyer_id:buyer.id,objective});
            if(saved?.error)return saved;
          }
        }
        const linePayload={bale_id:bale.id,product_id:product.id,quantity:Number(entry.quantity)};
        if(entry.line_id){const changed=await db.from("bale_items").update(linePayload).eq("id",entry.line_id);if(changed.error)return changed;retainedLineIds.push(entry.line_id);}
        else {const added=await db.from("bale_items").insert(linePayload).select().single();if(added.error)return added;retainedLineIds.push(added.data.id);}
      }
      if(form.id){
        const removed=(form.originalLineIds||[]).filter(id=>!retainedLineIds.includes(id));
        if(removed.length){const deleted=await db.from("bale_items").delete().in("id",removed);if(deleted.error)return deleted;}
      }
      close();setNotice(form.id?"Bulto actualizado correctamente":"Bulto guardado con sus productos. Listo se actualizó.");return{};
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
  const deleteBale=b=>requestConfirm("Eliminar bulto",`¿Eliminar ${b.name} y todas sus unidades declaradas? Esta acción no se puede deshacer.`,()=>run(()=>db.from("bales").delete().eq("id",b.id)),"Eliminar bulto");
  const toggleBaleStatus=async b=>{await run(()=>db.from("bales").update({status:b.status==="finalizado"?"abierto":"finalizado"}).eq("id",b.id));};
  const finishCollection=()=>open("pricing",{});
  const savePricing=async e=>{e.preventDefault();await run(async()=>{
    for(const i of currentItems){const mode=form[`mode_${i.id}`]||"none";const unit=mode==="unit"?Number(form[`price_${i.id}`]||0):mode==="bale"?Number(form[`price_${i.id}`]||0):null;const units=mode==="bale"?Number(form[`units_${i.id}`]||0):null;
      const r=await db.from("collection_items").update({price_mode:mode,unit_price:unit,units_per_bale:units}).eq("id",i.id);if(r.error)return r;}
    const r=await db.from("collections").update({status:"finalizada"}).eq("id",selectedId);if(!r.error){close();setNotice("Colecta finalizada y precios guardados");}return r;
  });};
  const toggleStatus=()=>run(()=>db.from("collections").update({status:selected.status==="finalizada"?"activa":"finalizada"}).eq("id",selectedId));
  const removeCollection=c=>requestConfirm("Eliminar colecta",`¿Eliminar la colecta "${c.name}"? El catálogo de productos no se modifica.`,async()=>{const ok=await run(()=>db.from("collections").delete().eq("id",c.id));if(ok&&selectedId===c.id)setSelectedId(null);},"Eliminar colecta");
  const removeCollectionItem=i=>requestConfirm("Eliminar producto de la colecta",`¿Eliminar "${i.product.name}" de esta colecta? El producto se conservará en el catálogo.`,()=>run(()=>db.from("collection_items").delete().eq("id",i.id)),"Eliminar de la colecta");
  const editCatalogProduct=p=>open("product",{id:p.id,name:p.name,code:p.code||"",channel:p.channel||"mercado_libre",addToCollection:false});
  const removeCatalogProduct=p=>requestConfirm("Eliminar producto",`¿Eliminar "${p.name}" del catálogo ${p.channel==="mayorista"?"Mayorista":"Mercado Libre"}?`,()=>run(()=>db.from("products").delete().eq("id",p.id)),"Eliminar producto");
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
  const printReport=buyerId=>{
    const reportNode=buyerId
      ? document.querySelector(`.buyer-report[data-buyer-id="${CSS.escape(String(buyerId))}"] .report-print-sheet`)
      : document.querySelector(".report-print-sheet.general");
    if(!reportNode){window.alert("No se encontró el informe para imprimir.");return;}
    const printWindow=window.open("","_blank","width=900,height=700");
    if(!printWindow){window.alert("El navegador bloqueó la ventana de impresión. Permití las ventanas emergentes para este sitio.");return;}
    const reportHtml=reportNode.outerHTML;
    printWindow.document.open();
    printWindow.document.write(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Control de mercadería</title>
<style>
@page{size:A4 portrait;margin:18mm}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#fff;color:#111;font-family:Arial,Helvetica,sans-serif}
.report-print-sheet{display:block!important;width:100%;margin:0;padding:0;background:#fff;color:#111;break-inside:avoid;page-break-inside:avoid}
.report-print-sheet h1{margin:0 0 5mm;padding:0;font-size:12pt;line-height:1.2;font-weight:700;text-transform:uppercase}
.report-print-sheet h2{margin:0 0 4mm;padding:0;font-size:9pt;line-height:1.2;font-weight:700}
.report-print-sheet table{width:100%;margin:0;border-collapse:collapse;table-layout:fixed;background:#fff;color:#111;font-size:7pt;line-height:1.15}
.report-print-sheet col.control-check-col{width:4%}
.report-print-sheet col.control-code-col{width:11%}
.report-print-sheet col.control-product-col{width:68%}
.report-print-sheet col.control-units-col{width:7%}
.report-print-sheet col.control-bales-col{width:10%}
.report-print-sheet th,.report-print-sheet td{height:14pt;min-height:14pt;border:.6pt solid #444;padding:1.2pt 3pt;color:#111;background:#fff;vertical-align:middle;font-weight:400}
.report-print-sheet thead th{height:15pt;font-weight:700;text-align:center}
.report-print-sheet tbody td:first-child{text-align:center}
.report-print-sheet .print-checkbox{display:inline-block;width:9pt;height:9pt;border:.7pt solid #333;vertical-align:middle}
.report-print-sheet .control-qty{text-align:center;white-space:nowrap}
.report-print-sheet tfoot td{font-weight:700}
.report-print-sheet tfoot td:nth-child(3){text-align:right}
.report-print-sheet tfoot td:last-child{text-align:center}
@media screen{body{padding:18mm}}
</style></head><body>${reportHtml}</body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.onload=()=>{printWindow.focus();printWindow.print();printWindow.onafterprint=()=>printWindow.close();};
  };
  const openLabel=()=>open("label",{recipient_name:"",route_code:"X",label_date:new Date(new Date().getTime()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10),transport:"",dni_cuit:"",address:"",locality:"",postal_code:"",phone:"",email:"",bale_count:"",declared_value:""});
  const selectLabelRecipient=name=>{
    const recipient=labelRecipients.find(r=>r.recipient_name.toLocaleLowerCase("es")===String(name||"").trim().toLocaleLowerCase("es"));
    if(!recipient){setForm(f=>({...f,recipient_name:name}));return;}
    setForm(f=>({...f,recipient_name:recipient.recipient_name,route_code:recipient.route_code||"X",transport:recipient.transport||"",dni_cuit:recipient.dni_cuit||"",address:recipient.address||"",locality:recipient.locality||"",postal_code:recipient.postal_code||"",phone:recipient.phone||"",email:recipient.email||"",label_date:new Date(new Date().getTime()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10),bale_count:"",declared_value:""}));
  };
  const saveAndPrintLabel=async e=>{
    e.preventDefault();
    if(!form.recipient_name?.trim())return;
    setBusy(true);
    try{
      const payload={recipient_name:form.recipient_name.trim(),route_code:(form.route_code||"X").trim()||"X",transport:form.transport?.trim()||"",dni_cuit:form.dni_cuit?.trim()||"",address:form.address?.trim()||"",locality:form.locality?.trim()||"",postal_code:form.postal_code?.trim()||"",phone:form.phone?.trim()||"",email:form.email?.trim()||""};
      const saved=await db.from("label_recipients").upsert(payload,{onConflict:"recipient_name"}).select().single();
      if(saved.error)throw saved.error;
      setLabelRecipients(old=>[...old.filter(r=>r.id!==saved.data.id&&r.recipient_name.toLocaleLowerCase("es")!==payload.recipient_name.toLocaleLowerCase("es")),saved.data].sort((a,b)=>a.recipient_name.localeCompare(b.recipient_name,"es")));
      setLabelToPrint({...payload,label_date:form.label_date||new Date().toISOString().slice(0,10),bale_count:form.bale_count||"",declared_value:form.declared_value||""});
      setModal(null);setNotice("Destinatario guardado. Preparando rótulo para imprimir.");
    }catch(err){setError(err.message||String(err));}
    finally{setBusy(false);}
  };
  const formatLabelDate=value=>value?new Date(`${value}T12:00:00`).toLocaleDateString("es-AR"):"";
  const formatReportDate=value=>value?new Date(`${value}T12:00:00`).toLocaleDateString("es-AR",{day:"2-digit",month:"2-digit"}):"";
  const formatTodayReportDate=()=>new Date().toLocaleDateString("es-AR",{day:"2-digit",month:"2-digit"});
  const renderControlSheet=(title,its,totalBales,kind="buyer")=>{
    const reportItems=its.filter(i=>Number(i.ready)>0);
    const blankRows=Array.from({length:Math.max(0,6-reportItems.length)},(_,index)=>({id:`blank-${index}`}));
    return <div className={`report-print-sheet ${kind}`}>
      <h1>{title}</h1><h2>CONTROL DE MERCADERÍA</h2>
      <table>
        <colgroup><col className="control-check-col"/><col className="control-code-col"/><col className="control-product-col"/><col className="control-units-col"/><col className="control-bales-col"/></colgroup>
        <thead><tr><th aria-label="Control"></th><th>Código</th><th>Producto</th><th>Cant.</th><th>Bultos</th></tr></thead>
        <tbody>
          {reportItems.map(i=><tr key={i.id}><td className="control-check-cell"><span className="print-checkbox"></span></td><td>{i.product.code||""}</td><td>{i.product.name}</td><td className="control-qty">{fmt(i.ready||0)}</td><td className="control-qty">{fmt(i.baleCount||0)}</td></tr>)}
          {blankRows.map(row=><tr key={row.id} className="control-blank-row"><td><span className="print-checkbox"></span></td><td></td><td></td><td></td><td></td></tr>)}
        </tbody>
        <tfoot><tr><td></td><td></td><td className="control-total-label">Total</td><td></td><td className="control-qty">{fmt(totalBales||0)}</td></tr></tfoot>
      </table>
    </div>;
  };
  const renderBaleCard=b=><article className="bale-card" key={b.id}><div className="bale-head"><div className="bale-icon"><Boxes size={18}/></div><div><strong>{b.name}</strong><span>{b.lines.length} productos · {b.status||"abierto"}</span></div><div className="bale-tools"><button className="tiny-edit" onClick={()=>editBale(b)}><Pencil size={13}/> Editar</button><button className="tiny-edit" onClick={()=>toggleBaleStatus(b)}>{b.status==="finalizado"?"Reabrir":"Finalizar"}</button><button className="tiny-edit danger" onClick={()=>deleteBale(b)}><Trash2 size={14}/></button></div></div>{b.lines.map(l=><div className="bale-line" key={l.id}><span>{l.product.name}</span><b>{fmt(l.quantity)}</b></div>)}<button className="add-bale-line" onClick={()=>openLine(b)}><CirclePlus size={15}/> Agregar producto</button></article>;

  if(!db)return <div className="app-shell"><main className="panel"><h1>Configurá Supabase</h1><p>Completá VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env.</p></main></div>;
  const active=collections.filter(c=>c.status!=="finalizada"),finished=collections.filter(c=>c.status==="finalizada");
  const history=(historyType==="mercado_libre"?finished.filter(c=>c.type==="mercado_libre"):finished.filter(c=>c.type==="mayorista"));
  return <div className="app-shell">
    <header className="topbar"><div className="brand"><img className="brand-logo" src={logo} alt="Textil Online Rosario"/><div><strong>TEXTIL ONLINE ROSARIO</strong><span>CONTROL DE COLECTAS</span></div></div><div className="top-actions"><span className="live-dot"><i/> Sincronizado en vivo</span><button className="icon-btn" onClick={()=>load()}><RefreshCw size={17}/></button><button className="share-btn" onClick={share}><Share2 size={16}/> Compartir enlace</button></div></header>
    {error&&<div className="error-banner">Error: {error}<button onClick={()=>load()}>Reintentar</button></div>}{notice&&<div className="toast"><Check size={16}/>{notice}</div>}
    <main className="main">
    {!selected?<><div className="page-heading"><div><p className="eyebrow">GESTIÓN DEL DEPÓSITO</p><h1>Colectas</h1><p className="muted">Objetivos, embalaje y seguimiento compartido.</p></div><div className="page-heading-actions"><button className="secondary-btn" onClick={openLabel}><Printer size={17}/> Rótulos</button><button className="primary-btn" onClick={createCollection}><CirclePlus size={17}/> Nueva colecta</button></div></div>
      <section className="panel"><div className="panel-heading"><div><h2>Activas</h2><p>Colectas en curso</p></div></div>{loading?"Cargando…":!active.length?<div className="empty-inline">No hay colectas activas.</div>:<div className="collection-grid">{active.map(c=><article className="collection-card" key={c.id}><div className="card-top"><span className="card-icon">{c.type==="mayorista"?<Store/>:<ShoppingCart/>}</span><span className="status active">Activa</span></div><h3>{c.name}</h3><p className="card-date">{c.type==="mayorista"?"Mayorista":"Mercado Libre"} · {c.collection_date||"Sin fecha"}</p><button className="primary-btn" onClick={()=>setSelectedId(c.id)}>Abrir colecta</button><button className="tiny-edit danger" onClick={()=>removeCollection(c)}><Trash2 size={14}/> Eliminar</button></article>)}</div>}</section>
      <section className="panel"><div className="panel-heading"><div><h2>Historial</h2><p>Separado por tipo de colecta.</p></div></div><div className="tabs"><button className={historyType==="mercado_libre"?"active":""} onClick={()=>{setHistoryType("mercado_libre");setHistoryBuyer("");}}>Mercado Libre</button><button className={historyType==="mayorista"?"active":""} onClick={()=>{setHistoryType("mayorista");setHistoryBuyer("");}}>Mayorista</button></div>{historyType==="mayorista"&&<div className="buyer-filter"><button className={!historyBuyer?"selected":""} onClick={()=>setHistoryBuyer("")}>Todos los compradores</button>{[...new Set(history.flatMap(c=>buyers.filter(b=>b.collection_id===c.id).map(b=>b.name)))].map(n=><button key={n} className={historyBuyer===n?"selected":""} onClick={()=>setHistoryBuyer(n)}>{n}</button>)}</div>}<div className="collection-grid">{history.filter(c=>!historyBuyer||buyers.some(b=>b.collection_id===c.id&&b.name===historyBuyer)).map(c=><article className="collection-card" key={c.id}><h3>{c.name}</h3><p className="card-date">{c.collection_date||"Sin fecha"} · {buyers.filter(b=>b.collection_id===c.id).map(b=>b.name).join(", ")}</p><button className="secondary-btn" onClick={()=>setSelectedId(c.id)}>Ver informe</button><button className="tiny-edit danger" onClick={()=>removeCollection(c)}><Trash2 size={14}/> Eliminar colecta</button></article>)}</div>{!history.length&&<div className="empty-inline">Todavía no hay colectas en este historial.</div>}</section>
      <section className="panel"><div className="panel-heading"><div><h2>Catálogos de productos</h2><p>Productos separados por canal de venta.</p></div><button className="primary-btn" onClick={()=>open("product",{name:"",code:"",channel:catalogType,addToCollection:false})}><CirclePlus size={16}/> Nuevo producto</button></div><div className="tabs catalog-tabs"><button className={catalogType==="mercado_libre"?"active":""} onClick={()=>{setCatalogType("mercado_libre");setCatalogSearch("");}}>Mercado Libre</button><button className={catalogType==="mayorista"?"active":""} onClick={()=>{setCatalogType("mayorista");setCatalogSearch("");}}>Mayorista</button></div><input className="catalog-search" value={catalogSearch} onChange={e=>setCatalogSearch(e.target.value)} placeholder="Buscar por nombre o código…"/><div className="table-wrap"><table><thead><tr><th>Producto</th><th>Código</th><th></th></tr></thead><tbody>{products.filter(p=>(p.channel||"mercado_libre")===catalogType&&`${p.name} ${p.code||""}`.toLowerCase().includes(catalogSearch.toLowerCase())).map(p=><tr key={p.id}><td>{p.name}</td><td>{p.code||"—"}</td><td><button className="tiny-edit" onClick={()=>editCatalogProduct(p)}><Pencil size={14}/></button><button className="tiny-edit danger" onClick={()=>removeCatalogProduct(p)}><Trash2 size={14}/></button></td></tr>)}</tbody></table></div></section>
    </>:<>
      <button className="back-link" onClick={()=>setSelectedId(null)}><ArrowLeft size={16}/> Todas las colectas</button>
      <div className="detail-heading"><div><p className="eyebrow">{selected.type==="mayorista"?"COLECTA MAYORISTA":"COLECTA MERCADO LIBRE"} · {selected.status}</p><h1>{selected.name}</h1><p className="muted">{selected.collection_date||"Sin fecha"}</p></div><div className="heading-actions"><button className="secondary-btn" onClick={selected.status==="finalizada"?toggleStatus:finishCollection}>{selected.status==="finalizada"?"Reabrir":"Finalizar"}</button></div></div>
      <section className="overview"><div className="overview-main"><div className="overview-label">PROGRESO DE LA COLECTA</div><div className="overview-number">{totals.percent}%</div><div className="progress-track large"><i style={{width:`${Math.min(100,totals.percent)}%`}}/></div><div className="overview-caption"><b>{fmt(totals.ready)} Listo</b><span>de {fmt(totals.objective)} Objetivo</span></div></div><div className="stat-box"><span>PRODUCTOS</span><strong>{totals.products}</strong></div><div className="stat-box"><span>BULTOS</span><strong>{totals.bales}</strong></div><div className="stat-box"><span>LISTO</span><strong>{fmt(totals.ready)}</strong></div></section>
      <nav className="tabs"><button className={tab==="productos"?"active":""} onClick={()=>setTab("productos")}><Package size={16}/> Productos</button><button className={tab==="bultos"?"active":""} onClick={()=>setTab("bultos")}><Boxes size={16}/> Bultos</button><button className={tab==="informe"?"active":""} onClick={()=>setTab("informe")}><Printer size={16}/> Informe</button></nav>
      {tab==="productos"&&<section className="panel"><div className="panel-heading"><div><h2>Productos y Objetivos</h2><p>Asigná objetivos generales o por comprador.</p></div><button className="primary-btn" onClick={()=>open("chooseProduct",{})}><CirclePlus size={16}/> Agregar del catálogo</button></div>{selected.type==="mayorista"&&<div className="buyer-filter">{currentBuyers.map(b=><span className="buyer-chip" key={b.id}>{b.name}</span>)}<button className="secondary-btn" onClick={addBuyer}>+ Comprador</button></div>}<div className="product-list">{currentItems.map(i=><article className="product-row" key={i.id}><div className="product-name"><div className="product-avatar">{i.product.name[0]}</div><div><strong>{i.product.name}</strong><span>{i.product.code||"Sin código"}</span></div></div><div className="product-metric"><span>OBJETIVO</span><strong>{fmt(i.objective)}</strong>{selected.type==="mayorista"&&<small className="objective-by-buyer">{currentBuyers.map(b=>{const t=i.itemTargets.find(x=>x.buyer_id===b.id);return <span key={b.id}>{b.name}: <b>{fmt(t?.objective||0)}</b></span>})}</small>}</div><div className="product-metric ready"><span>LISTO</span><strong>{fmt(i.ready)}</strong>{productIsOverObjective(i)&&<small className="objective-warning-inline">Objetivo superado</small>}</div><div className="product-progress"><div className="progress-track"><i style={{width:`${Math.min(100,i.objective?i.ready/i.objective*100:0)}%`}}/></div></div><div className="product-row-actions"><button className="tiny-edit" onClick={()=>addToCollection(i.product)} title="Editar producto"><Pencil size={14}/></button>{selected.type==="mayorista"&&<button className="tiny-edit danger" onClick={()=>removeCollectionItem(i)} title="Eliminar de la colecta"><Trash2 size={14}/></button>}</div></article>)}</div><div className="helper-note">El catálogo general se conserva aunque se elimine una colecta.</div></section>}
      {tab==="bultos"&&<section className="panel"><div className="panel-heading"><div><h2>Armado de bultos</h2><p>{selected.type==="mayorista"?"Bultos organizados por negocio.":"Bultos de Mercado Libre."}</p></div><button className="primary-btn" onClick={createBale}><CirclePlus size={16}/> Nuevo bulto</button></div>{selected.type==="mayorista"?currentBuyers.map(b=>{const businessBales=currentBales.filter(x=>x.buyer_id===b.id);return <section className="bale-business-group" key={b.id}><div className="bale-business-heading"><h3>{b.name}</h3><span>{businessBales.length} bultos</span></div>{businessBales.length?<div className="bale-grid">{businessBales.map(renderBaleCard)}</div>:<div className="empty-inline">Todavía no hay bultos para este negocio.</div>}</section>}):<div className="bale-grid">{currentBales.map(renderBaleCard)}</div>}{selected.type==="mayorista"&&currentBales.some(b=>!b.buyer_id)&&<section className="bale-business-group"><div className="bale-business-heading"><h3>Sin negocio asignado</h3></div><div className="bale-grid">{currentBales.filter(b=>!b.buyer_id).map(renderBaleCard)}</div></section>}</section>}
      {tab==="informe"&&<section className="panel report-panel"><div className="panel-heading no-print"><div><h2>Resumen de la colecta</h2><p>Resumen general y detalle por comprador.</p></div><div className="panel-actions"><button className="secondary-btn" onClick={exportCsv}><Download size={16}/> CSV</button><button className="primary-btn" onClick={()=>printReport(null)}><Printer size={16}/> Imprimir colecta</button></div></div><div className="report-print-area">{renderControlSheet(`${selected.name} (${formatTodayReportDate()})`,currentItems,currentBales.length,"general")}</div><div className="report-summary"><div><span>OBJETIVO</span><b>{fmt(totals.objective)}</b></div><div><span>LISTO</span><b>{fmt(totals.ready)}</b></div><div><span>BULTOS</span><b>{fmt(totals.bales)}</b></div></div><div className="report-general"><h3 className="report-section-title">Resumen general</h3><ReportTable items={currentItems} priceFor={priceFor} balePriceFor={balePriceFor}/></div>{selected.type==="mayorista"&&currentBuyers.map(b=>{const s=buyerSummary(b.id);return <div className="buyer-report" data-buyer-id={b.id} key={b.id}>{renderControlSheet(`${selected.name} - ${b.name} (${formatTodayReportDate()})`,s.items,s.bales,"buyer")}<div className="buyer-report-heading"><h3>{b.name}</h3><div className="panel-actions no-print"><button className="secondary-btn" onClick={()=>exportBuyerCsv(b)}><Download size={15}/> CSV</button><button className="secondary-btn" onClick={()=>printReport(b.id)}><Printer size={15}/> Imprimir negocio</button></div></div><p>Objetivo: {fmt(s.objective)} · Listo: {fmt(s.ready)} · Bultos: {s.bales}</p><ReportTable items={s.items} priceFor={priceFor} balePriceFor={balePriceFor}/></div>})}<h3 className="report-section-title">Detalle de bultos</h3>{currentBales.map(b=><div className="report-bale" key={b.id}><strong>{b.name} · {b.buyer?.name||"General"}</strong><span>{b.lines.map(l=>`${l.product.name}: ${fmt(l.quantity)}`).join(" · ")}</span></div>)}</section>}
    </>}
    </main>
    {labelToPrint&&<section className="label-print-sheet"><h1>NOTA DE ENVÍO</h1><h2>ROSARIO - {labelToPrint.route_code||"X"}</h2><p>Fecha: {formatLabelDate(labelToPrint.label_date)}</p><p>Transporte: {labelToPrint.transport}</p>
      <h2>DATOS DEL REMITENTE</h2><p>Nombre y apellido: Luciano Germán Maggiori</p><p>CUIT: 23427791769</p><p>Dirección: Suipacha 2118</p><p>Localidad: Rosario</p><p>CP: 2000</p><p>Teléfono: 2364715290</p><p>Mail: lucianogmaggiori15@gmail.com</p>
      <h2>DATOS DEL DESTINATARIO</h2><p>Nombre y apellido/razón social: {labelToPrint.recipient_name}</p><p>DNI/CUIT: {labelToPrint.dni_cuit}</p><p>Dirección: {labelToPrint.address}</p><p>Localidad: {labelToPrint.locality}</p><p>CP: {labelToPrint.postal_code}</p><p>Teléfono: {labelToPrint.phone}</p><p>Mail: {labelToPrint.email}</p><p>Cantidad de bultos: {labelToPrint.bale_count}</p><p>Valor declarado: {labelToPrint.declared_value}</p>
    </section>}
    <footer className="footer"><span>TEXTIL ONLINE ROSARIO · Control de colectas</span><span>Sincronización en tiempo real</span></footer>

    {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)close();}}><section className="bale-entry-modal" role="dialog" aria-modal="true">
      <div className="bale-entry-head"><div><p className="eyebrow">TEXTIL ONLINE ROSARIO</p><h2>{({collection:"Nueva colecta",buyer:"Nuevo comprador",product:"Producto de catálogo",objective:"Objetivo del producto",bale:form.id?"Editar bulto":"Nuevo bulto",line:"Agregar al bulto",pricing:"Configurar precios",chooseProduct:"Agregar producto",label:"Generar rótulo"})[modal]}</h2></div><button className="modal-close" onClick={close}><X size={18}/></button></div>
      {modal==="label"&&<form className="bale-entry-form label-entry-form" onSubmit={saveAndPrintLabel}>
        <p className="modal-hint">Los datos del remitente se completan automáticamente. Los destinatarios quedan guardados para próximas entregas.</p>
        <label className="modal-field"><span>Nombre y apellido / razón social del destinatario</span><input list="saved-label-recipients" required value={form.recipient_name||""} onChange={e=>selectLabelRecipient(e.target.value)} placeholder="Nombre del destinatario"/><datalist id="saved-label-recipients">{labelRecipients.map(r=><option key={r.id} value={r.recipient_name}/>)}</datalist></label>
        <div className="label-form-grid"><label className="modal-field"><span>Destino (ROSARIO - X)</span><input value={form.route_code??"X"} onChange={e=>setForm({...form,route_code:e.target.value})}/></label><label className="modal-field"><span>Fecha</span><input required type="date" value={form.label_date||""} onChange={e=>setForm({...form,label_date:e.target.value})}/></label><label className="modal-field"><span>Transporte</span><input value={form.transport||""} onChange={e=>setForm({...form,transport:e.target.value})} placeholder="Nombre del transporte"/></label><label className="modal-field"><span>DNI/CUIT</span><input value={form.dni_cuit||""} onChange={e=>setForm({...form,dni_cuit:e.target.value})}/></label><label className="modal-field label-field-wide"><span>Dirección</span><input value={form.address||""} onChange={e=>setForm({...form,address:e.target.value})}/></label><label className="modal-field"><span>Localidad</span><input value={form.locality||""} onChange={e=>setForm({...form,locality:e.target.value})}/></label><label className="modal-field"><span>CP</span><input value={form.postal_code||""} onChange={e=>setForm({...form,postal_code:e.target.value})}/></label><label className="modal-field"><span>Teléfono</span><input value={form.phone||""} onChange={e=>setForm({...form,phone:e.target.value})}/></label><label className="modal-field"><span>Mail</span><input type="email" value={form.email||""} onChange={e=>setForm({...form,email:e.target.value})}/></label><label className="modal-field"><span>Cantidad de bultos</span><input type="number" min="1" step="1" value={form.bale_count||""} onChange={e=>setForm({...form,bale_count:e.target.value})}/></label><label className="modal-field"><span>Valor declarado</span><input value={form.declared_value||""} onChange={e=>setForm({...form,declared_value:e.target.value})}/></label></div>
        <Actions close={close} busy={busy} label="Guardar e imprimir rótulo"/>
      </form>}
      {modal==="collection"&&<form className="bale-entry-form" onSubmit={saveCollection}><span className="form-label">Tipo de colecta</span><div className="type-choice"><button type="button" className={form.type==="mercado_libre"?"selected":""} onClick={()=>setForm({...form,type:"mercado_libre"})}><ShoppingCart/>Mercado Libre</button><button type="button" className={form.type==="mayorista"?"selected":""} onClick={()=>setForm({...form,type:"mayorista"})}><Store/>Mayorista</button></div><label className="modal-field"><span>Fecha</span><input required type="date" value={form.date||""} onChange={e=>setForm({...form,date:e.target.value})}/></label>{form.type==="mercado_libre"?<p className="modal-hint">El título de la colecta será automáticamente la fecha seleccionada.</p>:<><label className="modal-field"><span>Nombre de la colecta</span><input required value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Ej.: CARREFOUR 25/12"/></label><label className="modal-field"><span>Reutilizar estructura de una colecta anterior (opcional)</span><select value={form.templateId||""} onChange={e=>{const c=collections.find(x=>x.id===e.target.value);setForm({...form,templateId:e.target.value,name:c?.name||form.name});}}><option value="">Crear compradores manualmente</option>{collections.filter(c=>c.type==="mayorista").map(c=><option key={c.id} value={c.id}>{c.name} · {c.collection_date||"sin fecha"}</option>)}</select><small>Se copiarán los nombres de los compradores / negocios.</small></label>{!form.templateId&&<label className="modal-field"><span>Compradores iniciales (separados por coma)</span><input value={form.buyerNames||""} onChange={e=>setForm({...form,buyerNames:e.target.value})} placeholder="Bosque, Avellaneda, Arijón"/></label>}</>}<Actions close={close} busy={busy}/></form>}
      {modal==="buyer"&&<form className="bale-entry-form" onSubmit={saveBuyer}><label className="modal-field"><span>Nombre del comprador / negocio</span><input required autoFocus value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})}/></label><Actions close={close} busy={busy}/></form>}
      {modal==="product"&&<form className="bale-entry-form" onSubmit={saveProduct}><label className="modal-field"><span>Nombre del producto</span><input required autoFocus value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})}/></label><label className="modal-field"><span>Código alfanumérico (opcional)</span><input value={form.code||""} onChange={e=>setForm({...form,code:e.target.value})} placeholder="Ej.: ALF-001"/></label>{selected||form.id?<div className="catalog-channel-note">Se guardará en el catálogo <strong>{(selected?.type||form.channel)==="mayorista"?"Mayorista":"Mercado Libre"}</strong>.</div>:<label className="modal-field"><span>Catálogo</span><select value={form.channel||catalogType} onChange={e=>setForm({...form,channel:e.target.value})}><option value="mercado_libre">Mercado Libre</option><option value="mayorista">Mayorista</option></select></label>}{selected&&<label className="check-row"><input type="checkbox" checked={!!form.addToCollection} onChange={e=>setForm({...form,addToCollection:e.target.checked})}/> Agregar también a esta colecta</label>}{form.addToCollection&&<label className="modal-field"><span>Objetivo</span><input type="number" min="0" value={form.objective||"0"} onChange={e=>setForm({...form,objective:e.target.value})}/></label>}{form.addToCollection&&selected?.type==="mayorista"&&currentBuyers.map(b=><label className="modal-field" key={b.id}><span>Objetivo · {b.name}</span><input type="number" min="0" value={form[`buyer_${b.id}`]||"0"} onChange={e=>setForm({...form,[`buyer_${b.id}`]:e.target.value})}/></label>)}<Actions close={close} busy={busy}/></form>}
      {modal==="chooseProduct"&&<div className="bale-entry-form"><label className="modal-field"><span>Producto del catálogo</span><select value={form.product_id||""} onChange={e=>setForm({...form,product_id:e.target.value})}><option value="">Seleccionar</option>{channelProducts.filter(p=>!currentItems.some(i=>i.product_id===p.id)).map(p=><option value={p.id} key={p.id}>{p.name} {p.code?`· ${p.code}`:""}</option>)}</select></label><button className="primary-btn" onClick={()=>{const p=products.find(x=>x.id===form.product_id);if(p){close();addToCollection(p);}}}>Continuar</button><button className="secondary-btn" onClick={()=>{close();open("product",{name:"",code:"",addToCollection:true});}}>Crear producto nuevo</button></div>}
      {modal==="objective"&&<form className="bale-entry-form" onSubmit={saveObjective}><strong>{form.product?.name}</strong>{selected?.type==="mayorista"?currentBuyers.map(b=><label className="modal-field" key={b.id}><span>Objetivo · {b.name}</span><input type="number" min="0" value={form[`buyer_${b.id}`]??"0"} onChange={e=>setForm({...form,[`buyer_${b.id}`]:e.target.value})}/></label>):<label className="modal-field"><span>Objetivo total</span><input type="number" min="0" value={form.objective||"0"} onChange={e=>setForm({...form,objective:e.target.value})}/></label>}<Actions close={close} busy={busy}/></form>}
      {modal==="bale"&&<form className="bale-entry-form" onSubmit={saveBale}><label className="modal-field"><span>Comprador / negocio</span>{selected?.type==="mayorista"?<select required value={form.buyer_id||""} onChange={e=>{const buyerId=e.target.value;const entries=(form.entries||[]).map(entry=>{const it=currentItems.find(x=>x.product_id===entry.product_id);const t=it?.itemTargets.find(x=>x.buyer_id===buyerId);return {...entry,objective:String(t?.objective||0)};});setForm({...form,buyer_id:buyerId,name:form.id?form.name:`Bulto ${nextBaleNumber(buyerId)}`,entries});}}><option value="">Seleccionar comprador</option>{currentBuyers.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select>:<span className="modal-hint">Mercado Libre</span>}</label><label className="modal-field"><span>Identificación del bulto</span><input value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})}/></label><div className="modal-section-title">Productos del bulto</div>{(form.entries||[]).map((entry,idx)=>{const draftTotal=(form.entries||[]).filter(x=>x.product_id===entry.product_id).reduce((sum,x)=>sum+Number(x.quantity||0),0);const warning=objectiveWarning(entry.product_id,draftTotal,form.buyer_id,form.id,false,entry.objective);return <div className="bale-draft-row" key={idx}><div className="modal-field"><span>Producto</span><select required value={entry.product_id} onChange={e=>{const v=[...(form.entries||[])];v[idx]={...v[idx],product_id:e.target.value};const it=currentItems.find(x=>x.product_id===e.target.value);v[idx].objective=it?String(selected?.type==="mayorista"?(it.itemTargets.find(t=>t.buyer_id===form.buyer_id)?.objective||0):it.objective):"0";setForm({...form,entries:v});}}><option value="">Seleccionar producto</option>{channelProducts.filter(p=>p.id===entry.product_id||!(form.entries||[]).some((x,j)=>j!==idx&&x.product_id===p.id)).map(p=><option key={p.id} value={p.id}>{p.name}{p.code?` · ${p.code}`:""}</option>)}</select></div><label className="modal-field"><span>Objetivo {selected?.type==="mayorista"?"del negocio":"de la colecta"}</span><input type="number" min="0" value={entry.objective||"0"} onChange={e=>{const v=[...(form.entries||[])];v[idx]={...v[idx],objective:e.target.value};setForm({...form,entries:v});}}/></label><label className="modal-field"><span>Cantidad a embalar</span><input required type="number" min="0" step="1" value={entry.quantity||"0"} onChange={e=>{const v=[...(form.entries||[])];v[idx]={...v[idx],quantity:e.target.value};setForm({...form,entries:v});}}/></label><button type="button" className="tiny-edit danger" onClick={()=>setForm({...form,entries:form.entries.filter((_,i)=>i!==idx)})}><Trash2 size={14}/></button>{warning&&<div className="objective-warning">Atención: con este bulto se supera el objetivo de este producto. Total previsto: {fmt(warning.total)} de {fmt(warning.objective)} (exceso: {fmt(warning.excess)}).</div>}</div>})}<button type="button" className="secondary-btn" onClick={()=>setForm({...form,entries:[...(form.entries||[]),emptyBaleEntry()]})}><CirclePlus size={15}/> Añadir otro producto</button><button type="button" className="inline-create-toggle create-product-below" onClick={()=>{const entries=[...(form.entries||[])];const idx=Math.max(0,entries.length-1);entries[idx]={...entries[idx],showNewProduct:!entries[idx].showNewProduct};setForm({...form,entries});}}>+ Crear producto nuevo en este catálogo</button>{(form.entries||[]).map((entry,idx)=>entry.showNewProduct?<div className="new-bale-product new-bale-product-below" key={`new-${idx}`}><input placeholder="Nombre del producto nuevo" value={entry.newProductName||""} onChange={e=>{const v=[...(form.entries||[])];v[idx]={...v[idx],newProductName:e.target.value};setForm({...form,entries:v});}}/><input placeholder="Código (opcional)" value={entry.newProductCode||""} onChange={e=>{const v=[...(form.entries||[])];v[idx]={...v[idx],newProductCode:e.target.value};setForm({...form,entries:v});}}/><button type="button" className="secondary-btn" disabled={busy} onClick={()=>createProductForBale(idx)}>Crear y usar producto</button></div>:null)}<p className="modal-hint">Los productos nuevos se guardan en el catálogo correspondiente y se incorporan a esta colecta automáticamente.</p><Actions close={close} busy={busy} label={form.id?"Guardar cambios del bulto":"Guardar bulto y productos"}/></form>}
      {modal==="line"&&<form className="bale-entry-form" onSubmit={saveLine}><p>Bulto: <strong>{form.bale?.name}</strong>{form.bale?.buyer&&` · ${form.bale.buyer.name}`}</p><label className="modal-field"><span>Producto (incluye los que aún no tienen Objetivo)</span><select required value={form.product_id||""} onChange={e=>{const i=currentItems.find(x=>x.product_id===e.target.value);const t=i?.itemTargets.find(x=>x.buyer_id===form.bale?.buyer_id);setForm({...form,product_id:e.target.value,objective:String(selected?.type==="mayorista"?(t?.objective||0):(i?.objective||0))});}}><option value="">Seleccionar producto del catálogo</option>{channelProducts.map(p=><option key={p.id} value={p.id}>{p.name}{p.code?` · ${p.code}`:""}</option>)}</select></label><label className="modal-field"><span>Objetivo {selected?.type==="mayorista"?"del negocio":"de la colecta"}</span><input type="number" min="0" value={form.objective||"0"} onChange={e=>setForm({...form,objective:e.target.value})}/></label><label className="modal-field"><span>Cantidad a embalar</span><input required type="number" min="0" step="1" value={form.quantity||"0"} onChange={e=>setForm({...form,quantity:e.target.value})}/></label>{(()=>{const warning=objectiveWarning(form.product_id,form.quantity,form.bale?.buyer_id,form.bale?.id,true,form.objective);return warning?<div className="objective-warning">Atención: con esta cantidad se supera el objetivo del producto. Total previsto: {fmt(warning.total)} de {fmt(warning.objective)} (exceso: {fmt(warning.excess)}).</div>:null;})()}<Actions close={close} busy={busy}/></form>}
      {modal==="pricing"&&<form className="bale-entry-form" onSubmit={savePricing}><p>Configuración opcional de precios para el informe final.</p>{currentItems.map(i=><div className="price-config" key={i.id}><strong>{i.product.name}</strong><label className="modal-field"><span>Tipo de precio</span><select value={form[`mode_${i.id}`]||"none"} onChange={e=>setForm({...form,[`mode_${i.id}`]:e.target.value})}><option value="none">Sin precio</option><option value="unit">Precio unitario</option><option value="bale">Precio por bulto</option></select></label>{(form[`mode_${i.id}`]==="unit"||form[`mode_${i.id}`]==="bale")&&<label className="modal-field"><span>{form[`mode_${i.id}`]==="unit"?"Precio unitario ($)":"Precio por bulto ($)"}</span><input type="number" min="0" step="0.01" value={form[`price_${i.id}`]||""} onChange={e=>setForm({...form,[`price_${i.id}`]:e.target.value})}/></label>}{form[`mode_${i.id}`]==="bale"&&<label className="modal-field"><span>Unidades por bulto (opcional)</span><input type="number" min="1" step="1" value={form[`units_${i.id}`]||""} onChange={e=>setForm({...form,[`units_${i.id}`]:e.target.value})}/><small>Si se completa, se calcula un precio unitario estimado.</small></label>}</div>)}<Actions close={close} busy={busy} label="Guardar y finalizar"/></form>}
    </section></div>}
    {confirmDialog&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setConfirmDialog(null);}}><section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title"><div className="confirm-dialog-mark"><X size={18}/></div><h2 id="confirm-title">{confirmDialog.title}</h2><p>{confirmDialog.message}</p><div className="modal-actions"><button type="button" className="secondary-btn" onClick={()=>setConfirmDialog(null)}>Cancelar</button><button type="button" className="danger-confirm-btn" onClick={acceptConfirm}>{confirmDialog.confirmLabel}</button></div></section></div>}
  </div>;
}
function Actions({close,busy,label="Guardar"}){return <div className="modal-actions"><button type="button" className="secondary-btn" onClick={close} disabled={busy}>Cancelar</button><button type="submit" className="primary-btn" disabled={busy}>{busy?"Guardando…":label}</button></div>}
function ReportTable({items,priceFor,balePriceFor}){return <div className="table-wrap"><table><thead><tr><th>Producto</th><th>Objetivo</th><th>Listo</th><th>Bultos</th><th>Precio unitario</th><th>Precio por bulto</th><th>Valor Listo</th></tr></thead><tbody>{items.map(i=>{const p=priceFor(i),bp=balePriceFor(i);return <tr key={i.id}><td>{i.product.name}</td><td>{fmt(i.objective)}</td><td>{fmt(i.ready)}</td><td>{fmt(i.baleCount)}</td><td>{p==null?"—":money(p)}</td><td>{bp==null?"—":money(bp)}</td><td>{p==null?"—":money(p*i.ready)}</td></tr>})}</tbody></table></div>}
