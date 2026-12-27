import React,{useState,useEffect,useCallback,useMemo,useRef}from"react";
import{createRoot}from"react-dom/client";
import{supabase,BUCKET,TABLE_NAME,I,uid,fmtUSD,fmtARS,reorder,gcalDueUrl,copyShot,hoyLocal,ymd,lunesDelMes,ddmm,semLbl,fmtFecha,MONTHS,DEFAULT_SECTIONS,DEFAULT_TARJETAS_RT,emptyPeriod,templateFromPeriod,findSource,useSupabaseState,useSortable,Card,ST,NI,TI,TA,Badge,PT,Grip,PayStatus,SyncBadge}from"./base.jsx";
import{aMovimiento,calcularMes,CATEGORIAS}from"./calculo.js";
import{Movil}from"./movil.jsx";

// Columnas de consumos_personales. Del JSON "raw" se traen solo los datos que usa la app.
const COLS="id,source,source_id,date_created,description,amount,currency_id,categoria,card_last4,card_holder,status,asignacion,motivo,contraparte,inst:raw->installments,tipo:raw->>tipo,dir:raw->>direccion,rl4:raw->>consumo_last4,nota:raw->>nota";
const useEsMovil=()=>{const q="(max-width: 899px)";const[v,setV]=useState(()=>window.matchMedia(q).matches);useEffect(()=>{const m=window.matchMedia(q);const f=()=>setV(m.matches);m.addEventListener("change",f);return()=>m.removeEventListener("change",f)},[]);return v};
const SIN_MOVS=[];

function Login(){
  const[email,setEmail]=useState("");
  const[password,setPassword]=useState("");
  const[err,setErr]=useState("");
  const[loading,setLoading]=useState(false);
  const submit=async(e)=>{e.preventDefault();setErr("");setLoading(true);const{error}=await supabase.auth.signInWithPassword({email,password});if(error)setErr(error.message==="Invalid login credentials"?"Email o contraseña incorrectos.":error.message);setLoading(false)};
  return <div className="ingreso"><form onSubmit={submit}>
    <h1>Finanzas E&amp;L</h1><p>Entrá con tu cuenta para ver el mes.</p>
    <label>Email<input type="email" required autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label>
    <label>Contraseña<input type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
    {err&&<p className="error" role="alert">{err}</p>}
    <button type="submit" disabled={loading}>{loading?"Entrando…":"Entrar"}</button>
  </form></div>;
}

function Root(){
  const[session,setSession]=useState(undefined);
  useEffect(()=>{
    supabase.auth.getSession().then(({data})=>setSession(data.session));
    const{data:sub}=supabase.auth.onAuthStateChange((_evt,sess)=>setSession(sess));
    return()=>sub.subscription.unsubscribe();
  },[]);
  if(session===undefined)return <div className="ingreso"><p>Cargando…</p></div>;
  if(!session)return <Login/>;
  return <App/>;
}

function App(){
  const now=new Date();
  const esMovil=useEsMovil();
  const[month,setMonth]=useState(()=>{try{const v=localStorage.getItem("last_month");return v!==null&&v!==""?Number(v):now.getMonth()}catch(e){return now.getMonth()}});
  const[year,setYear]=useState(()=>{try{const v=localStorage.getItem("last_year");return v!==null&&v!==""?Number(v):now.getFullYear()}catch(e){return now.getFullYear()}});
  useEffect(()=>{try{localStorage.setItem("last_month",String(month));localStorage.setItem("last_year",String(year))}catch(e){}},[month,year]);
  const pk=`${year}-${String(month+1).padStart(2,"0")}`;
  const[allData,setAllData,writePeriod,syncStatus]=useSupabaseState();
  const[expandedCards,setEC]=useState({});
  const[expandedRT,setERT]=useState({});
  const[showImport,setSI]=useState(false);
  const[saveFlash,setSF]=useState(false);
  const[gcalUser,setGcalUser]=useState(()=>{try{return localStorage.getItem("gcal_authuser")||"0"}catch(e){return"0"}});
  const[gcalSrc,setGcalSrc]=useState(()=>{try{return localStorage.getItem("gcal_src")||""}catch(e){return""}});
  const[linkPopover,setLP]=useState(null);
  const[linkInput,setLI]=useState("");
  const[periodFiles,setPF]=useState([]);
  const[uploading,setUploading]=useState(false);
  const[convStatus,setCS]=useState({});
  const[openMd,setOpenMd]=useState(null);
  const fileInputRef=useRef(null);
  const cardFileRefs=useRef({});
  const bgInputRef=useRef(null);
  const[bgUploading,setBgUploading]=useState(false);

  const data=useMemo(()=>{if(allData[pk])return allData[pk];const s=findSource(allData,pk);return s?templateFromPeriod(s,pk):emptyPeriod()},[allData,pk]);
  const update=useCallback(fn=>{setAllData(prev=>{let cur=prev[pk]||(findSource(prev,pk)?templateFromPeriod(findSource(prev,pk),pk):emptyPeriod());const next=fn(JSON.parse(JSON.stringify(cur)));writePeriod(pk,next);return{...prev,[pk]:next}});setSF(true);setTimeout(()=>setSF(false),800)},[pk,setAllData,writePeriod]);

  const[feedSoloSinCat,setFeedSoloSinCat]=useState(false);
  const[syncing,setSyncing]=useState(false);
  const[lastSync,setLastSync]=useState(null);
  // Todos los movimientos del mes (de ustedes, de CORAZ, excluidos y sin asignar). El mes corta a las 00:00 de Argentina.
  const[filas,setFilas]=useState({pk:null,rows:[]});
  const loadMovs=useCallback(async()=>{
    try{
      const[yy,mm]=pk.split("-").map(Number);
      const sig=`${mm===12?yy+1:yy}-${String(mm%12+1).padStart(2,"0")}`;
      const{data:rows,error}=await supabase.from("consumos_personales").select(COLS).gte("date_created",`${pk}-01T00:00:00-03:00`).lt("date_created",`${sig}-01T00:00:00-03:00`).order("date_created",{ascending:false});
      if(error)throw error;
      setFilas({pk,rows:rows||[]});
    }catch(e){console.error("Error cargando movimientos:",e)}
  },[pk]);
  useEffect(()=>{loadMovs()},[loadMovs]);
  const movs=useMemo(()=>filas.pk===pk?filas.rows.map(r=>aMovimiento(r,data.dollarRate||0)):SIN_MOVS,[filas,pk,data.dollarRate]);
  // Asignación de movimientos: pareja / CORAZ / excluido / pendiente
  const[asigVerTodos,setAsigVerTodos]=useState(false);
  const[asigRecordar,setAsigRecordar]=useState({});
  const[asigEtiq,setAsigEtiq]=useState({});
  const[asigBusy,setAsigBusy]=useState(null);
  const asignar=async(row,a)=>{
    setAsigBusy(row.id);
    try{
      const{error}=await supabase.rpc("asignar_consumo",{p_id:row.id,p_asignacion:a,p_recordar:!!asigRecordar[row.id],p_etiqueta:(asigEtiq[row.id]||"").trim()||null});
      if(error)throw error;
      await loadMovs();
    }catch(e){alert("Error al asignar: "+e.message)}
    setAsigBusy(null);
  };
  // Desde el celular: asignar y categorizar de a un movimiento
  const asignarMov=async(m,a,recordar)=>{const{error}=await supabase.rpc("asignar_consumo",{p_id:m.id,p_asignacion:a,p_recordar:!!recordar,p_etiqueta:null});if(error)throw error;await loadMovs()};
  const categorizar=async(m,k,recordar)=>{
    const{error}=await supabase.from("consumos_personales").update({categoria:k}).eq("id",m.id);if(error)throw error;
    if(recordar){const{error:e2}=await supabase.from("reglas_asignacion").upsert({contraparte:m.contraparte,asignacion:m.asignacion,categoria:k},{onConflict:"contraparte"});if(e2)throw e2}
    await loadMovs();
  };
  const[aviso,setAviso]=useState("");const avisoT=useRef(null);
  const avisar=t=>{setAviso(t);clearTimeout(avisoT.current);avisoT.current=setTimeout(()=>setAviso(""),2400)};
  // Cuotas de compras anteriores que caen en este mes (vista v_arrastre_cuotas)
  const[cuotas,setCuotas]=useState([]);
  useEffect(()=>{let v=true;setCuotas([]);(async()=>{try{const{data:rows,error}=await supabase.from("v_arrastre_cuotas").select("last4,comercio,monto_cuota,cuota_num,cuota_total").eq("mes",pk);if(error)throw error;if(v)setCuotas((rows||[]).map(r=>({last4:r.last4||"",detalle:r.comercio||"",num:r.cuota_num,total:r.cuota_total,monto:Number(r.monto_cuota)||0})))}catch(e){console.error("Error cargando cuotas:",e)}})();return()=>{v=false}},[pk]);
  // Al volver a la app después de un rato, traer lo nuevo
  useEffect(()=>{const f=()=>{if(document.visibilityState==="visible")loadMovs()};document.addEventListener("visibilitychange",f);return()=>document.removeEventListener("visibilitychange",f)},[loadMovs]);
  // Servicios y peajes (nov-2026): datos que dejan sync-servicios y sync-telepase (lun/jue). Solo lectura.
  const[svc,setSvc]=useState({estado:[],peajesMes:[],impagas:[],sinBonif:[],facturas:[],consumos:[],cargado:false});
  const loadSvc=useCallback(async()=>{
    try{
      const[yy,mm]=pk.split("-").map(Number);
      const start=`${pk}-01`;const endD=new Date(yy,mm,1);const end=`${endD.getFullYear()}-${String(endD.getMonth()+1).padStart(2,"0")}-01`;
      const desde6=new Date(yy,mm-7,1).toISOString().slice(0,10);
      const[a,b,c,d,e,f]=await Promise.all([
        supabase.from("v_servicios_estado").select("*"),
        supabase.from("v_peajes_mes").select("*").eq("mes",pk),
        supabase.from("facturas_peaje").select("comprobante,concesionario,venc1,venc2,monto2,estado").neq("estado","pagado"),
        supabase.from("pasadas_peaje").select("fecha,hora,patente,tarifa").eq("estacion","0004").eq("sentido","CABA").eq("bonificacion",0).gte("hora","16:00").lte("hora","20:00").gte("fecha",start).lt("fecha",end),
        supabase.from("facturas_servicio").select("servicio,cuenta,numero,venc1,monto").gte("venc1",start).lt("venc1",end),
        supabase.from("consumos_servicio").select("servicio,fecha,consumo,unidad").gte("fecha",desde6).order("fecha",{ascending:true}),
      ]);
      const err=[a,b,c,d,e,f].find(x=>x.error);if(err)throw err.error;
      const sinBonif=(d.data||[]).filter(r=>{const w=new Date(r.fecha+"T12:00:00").getDay();return w>=1&&w<=5});
      setSvc({estado:a.data||[],peajesMes:b.data||[],impagas:c.data||[],sinBonif,facturas:e.data||[],consumos:f.data||[],cargado:true});
    }catch(err){console.error("Error cargando servicios:",err);setSvc(s=>({...s,cargado:true,error:String(err.message||err)}))}
  },[pk]);
  useEffect(()=>{loadSvc()},[loadSvc]);
  const runSyncNow=async()=>{
    setSyncing(true);
    try{
      const{error}=await supabase.functions.invoke("trigger-sync-mp",{body:{}});
      if(error)throw error;
      setLastSync(new Date());
      await loadMovs();
    }catch(e){alert("Error al sincronizar: "+e.message)}
    setSyncing(false);
  };

  const uploadBg=async(file)=>{if(!file)return;setBgUploading(true);try{const path=`${pk}/__bg__${file.name}`;await supabase.storage.from(BUCKET).upload(path,file,{upsert:true});update(d=>{d.bgPath=path;delete d.bgImage;return d});}catch(e){alert("Error al subir el fondo: "+e.message)}setBgUploading(false)};
  const removeBg=async()=>{try{if(data.bgPath)await supabase.storage.from(BUCKET).remove([data.bgPath])}catch(e){}update(d=>{d.bgImage="";d.bgPath="";return d})};
  const[bgUrl,setBgUrl]=useState("");
  useEffect(()=>{(async()=>{if(!data.bgPath){setBgUrl("");return}try{const{data:s}=await supabase.storage.from(BUCKET).createSignedUrl(data.bgPath,3600);setBgUrl(s?.signedUrl||"")}catch(e){setBgUrl("")}})()},[data.bgPath]);

  const secOrder=(()=>{const base=(data.sectionOrder&&data.sectionOrder.length)?data.sectionOrder:[...DEFAULT_SECTIONS];const missing=DEFAULT_SECTIONS.filter(s=>!base.includes(s));return[...base,...missing]})();
  const sectionsRef=useRef(null);
  useSortable(sectionsRef,secOrder.join(",")+esMovil, (from,to)=>update(d=>{const base=(d.sectionOrder&&d.sectionOrder.length)?[...d.sectionOrder]:[...DEFAULT_SECTIONS];const missing=DEFAULT_SECTIONS.filter(s=>!base.includes(s));d.sectionOrder=reorder([...base,...missing],from,to);return d}),".section-grip");

  // Item sortable refs
  const incRef=useRef(null);const expRef=useRef(null);
  useSortable(incRef,data.incomes.map(i=>i.id).join(",")+esMovil,(f,t)=>update(d=>{d.incomes=reorder(d.incomes,f,t);return d}));
  useSortable(expRef,data.expenses.map(e=>e.id).join(",")+esMovil,(f,t)=>update(d=>{d.expenses=reorder(d.expenses,f,t);return d}));

  // Load files for period (+ signed URLs, ya que el bucket es privado)
  const[fileUrls,setFileUrls]=useState({});
  const loadFiles=useCallback(async()=>{
    try{
      const{data:files}=await supabase.storage.from(BUCKET).list(pk);
      const list=(files||[]).filter(f=>f.name!==".emptyFolderPlaceholder");
      setPF(files||[]);
      const entries=await Promise.all(list.map(async f=>{try{const{data:s}=await supabase.storage.from(BUCKET).createSignedUrl(`${pk}/${f.name}`,3600);return[f.name,s?.signedUrl||"#"]}catch(e){return[f.name,"#"]}}));
      setFileUrls(Object.fromEntries(entries));
    }catch(e){setPF([]);setFileUrls({})}
  },[pk]);
  useEffect(()=>{loadFiles()},[loadFiles]);

  // Load + subscribe to conversion status (card_statements) for period
  useEffect(()=>{
    let cancelled=false;
    (async()=>{
      try{
        const{data:rows}=await supabase.from("card_statements").select("filename,status,markdown,error").eq("period_id",pk);
        if(cancelled)return;
        const m={};(rows||[]).forEach(r=>{m[r.filename]={status:r.status,markdown:r.markdown,error:r.error}});
        setCS(m);
      }catch(e){}
    })();
    const ch=supabase.channel(`cs-${pk}`).on("postgres_changes",{event:"*",schema:"public",table:"card_statements",filter:`period_id=eq.${pk}`},p=>{
      const row=p.new||p.old;if(!row)return;
      setCS(prev=>({...prev,[row.filename]:{status:row.status,markdown:row.markdown,error:row.error}}));
    }).subscribe();
    return()=>{cancelled=true;supabase.removeChannel(ch)};
  },[pk]);

  const uploadFile=async(file)=>{setUploading(true);try{const path=`${pk}/${file.name}`;await supabase.storage.from(BUCKET).upload(path,file,{upsert:true});await loadFiles();if(file.type==="application/pdf"){setCS(prev=>({...prev,[file.name]:{status:"processing"}}));supabase.functions.invoke("convert-statement",{body:{bucket:BUCKET,path,period:pk}}).catch(err=>console.error("Conversión falló:",err))}}catch(e){alert("Error al subir: "+e.message)}setUploading(false)};
  const deleteFile=async(name)=>{await supabase.storage.from(BUCKET).remove([`${pk}/${name}`]);await loadFiles()};
  const fileUrl=(name)=>fileUrls[name]||"#";
  const uploadCardFile=async(cIdx,file)=>{setUploading(true);try{const path=`${pk}/${file.name}`;await supabase.storage.from(BUCKET).upload(path,file,{upsert:true});await loadFiles();update(d=>{const c=d.cards[cIdx];if(!c.files)c.files=[];if(!c.files.includes(file.name))c.files.push(file.name);return d});if(file.type==="application/pdf"){setCS(prev=>({...prev,[file.name]:{status:"processing"}}));supabase.functions.invoke("convert-statement",{body:{bucket:BUCKET,path,period:pk}}).catch(err=>console.error("Conversión falló:",err))}}catch(e){alert("Error al subir: "+e.message)}setUploading(false)};
  const deleteCardFile=async(cIdx,name)=>{await supabase.storage.from(BUCKET).remove([`${pk}/${name}`]);await loadFiles();update(d=>{const c=d.cards[cIdx];c.files=(c.files||[]).filter(x=>x!==name);return d})};

  const dr=data.dollarRate||0;const toUSD=a=>dr>0?a/dr:0;
  const M=useMemo(()=>calcularMes({data,movs,cuotas,pk,hoy:hoyLocal()}),[data,movs,cuotas,pk]);
  const totalInc=data.incomes.reduce((s,i)=>s+(i.amount||0),0);
  const incEve=data.incomes.filter(i=>i.person==="Evelyn").reduce((s,i)=>s+(i.amount||0),0);
  const incLau=data.incomes.filter(i=>i.person==="Lautaro").reduce((s,i)=>s+(i.amount||0),0);
  const totalExpC=data.expenses.filter(e=>e.counted).reduce((s,e)=>s+(e.amount||0),0);
  const totalExpAll=data.expenses.reduce((s,e)=>s+(e.amount||0),0);
  const cardSum=data.cards.map(c=>{const td=c.deductions.reduce((s,d)=>s+(d.amount||0),0);return{...c,totalDed:td,realCost:(c.totalResumen||0)-td}});
  const totalCards=M.usaResumen?M.resumen:M.totTarjetas;
  const cl=data.cleaning||{agreement:"",weeks:[]};
  const clPay=cl.weeks.reduce((s,w)=>s+(w.pay||0),0);
  const clTrans=cl.weeks.reduce((s,w)=>s+(w.transport||0),0);
  const clAll=clPay+clTrans;
  const vi=data.viandas||{precioUnit:0,nota:"",entregas:[]};
  const viUnits=(vi.entregas||[]).reduce((s,w)=>s+(w.unidades||0),0);
  const viTotal=M.totViandas;
  const viPagado=M.totViandas-M.viandasPend;
  const totalEgr=M.gastado;
  const [shotMsg,setShotMsg]=useState("");
  const [viSel,setViSel]=useState({});
  const [viFechaPago,setViFechaPago]=useState(hoyLocal());
  const doShot=async(elId,name)=>{setShotMsg("Generando…");const ok=await copyShot(elId,name);setShotMsg(ok?"¡Copiado! Pegalo en WhatsApp":"");setTimeout(()=>setShotMsg(""),3000)};
  const saldo=totalInc-totalEgr;
  const alEve=data.allowanceEvelyn||{total:0,deductions:[]};
  const alLau=data.allowanceLautaro||{total:0,deductions:[]};
  const alEveDed=alEve.deductions.reduce((s,d)=>s+(d.amount||0),0);
  const alLauDed=alLau.deductions.reduce((s,d)=>s+(d.amount||0),0);

  const exportB=()=>{const d=data||emptyPeriod();const b=new Blob([JSON.stringify({[pk]:d},null,2)],{type:"application/json"});const u=URL.createObjectURL(b);const a=document.createElement("a");a.href=u;a.download=`backup_${pk}.json`;a.click();URL.revokeObjectURL(u)};
  const importB=e=>{const f=e.target.files?.[0];if(!f)return;const r=new FileReader();r.onload=ev=>{try{const p=JSON.parse(ev.target.result);const vals=Object.values(p);const imported=vals.length===1?vals[0]:vals[0];writePeriod(pk,imported);setAllData(prev=>({...prev,[pk]:imported}));setSI(false)}catch(er){alert("Archivo inválido")}};r.readAsText(f)};
  const resetPeriod=async()=>{if(!confirm(`¿Borrar TODOS los datos de ${pk}? Esta acción no se puede deshacer.`))return;try{await supabase.from(TABLE_NAME).delete().eq("id",pk);setAllData(prev=>{const n={...prev};delete n[pk];return n})}catch(e){alert("Error: "+e.message)}};
  const toggleCard=id=>setEC(p=>({...p,[id]:!p[id]}));
  const toggleRT=id=>setERT(p=>({...p,[id]:!p[id]}));
  const isNew=!allData[pk];

  const SECTION_LABELS={dollarRate:"Tipo de Cambio",incomes:"Ingresos",expenses:"Egresos",cashBudget:"Efectivo no registrado",cards:"Tarjetas de Crédito",consumosDashboard:"Dashboard Consumos",asignacion:"Asignar Movimientos",consumosTiempoReal:"Consumos en Tiempo Real",serviciosPeajes:"Servicios y peajes",reimbursements:"Reintegros",allowanceEvelyn:"Mensualidad Evelyn",allowanceLautaro:"Mensualidad Lautaro",cleaning:"Cuenta Limpieza",viandas:"Viandas",savings:"Ahorros",bankBalances:"Conciliación bancaria",notes:"Anotaciones",files:"Archivos del Mes"};

  const V=(()=>{
    const upd=fn=>update(d=>{if(!d.viandas)d.viandas={precioUnit:0,nota:"",entregas:[],pagos:[]};if(!d.viandas.entregas)d.viandas.entregas=[];if(!d.viandas.pagos)d.viandas.pagos=[];fn(d.viandas);return d});
    const ent=(vi.entregas||[]).slice().sort((x,y)=>(x.desde||"").localeCompare(y.desde||""));
    const pagos=(vi.pagos||[]).slice().sort((x,y)=>(x.fecha||"").localeCompare(y.fecha||""));
    const pu=vi.precioUnit||0;
    const selIds=ent.filter(w=>!w.paid&&viSel[w.id]).map(w=>w.id);
    const selUnits=ent.filter(w=>selIds.includes(w.id)).reduce((s2,w)=>s2+(w.unidades||0),0);
    const semanasTxt=(ws)=>{const l=ws.map(w=>w.desde?ddmm(w.desde):semLbl(w));return l.length>1?`${l.slice(0,-1).join(", ")} y ${l[l.length-1]}`:(l[0]||"")};
    const pagoWeeks=(pg)=>(vi.entregas||[]).filter(w=>(pg.semanas||[]).includes(w.id)).sort((x,y)=>(x.desde||"").localeCompare(y.desde||""));
    const concepto=(pg)=>`Viandas sem ${semanasTxt(pagoWeeks(pg))}`;
    const registrarPago=()=>{if(!selIds.length)return;const id=uid();const f=viFechaPago||hoyLocal();upd(x=>{const ws=x.entregas.filter(w=>selIds.includes(w.id));const unid=ws.reduce((s2,w)=>s2+(w.unidades||0),0);x.pagos.push({id,fecha:f,semanas:selIds,unidades:unid,precioUnit:x.precioUnit||0,monto:unid*(x.precioUnit||0)});ws.forEach(w=>{w.paid=true;w.fecha=f;w.paidAt=new Date().toISOString();w.pagoId=id})});setViSel({})};
    const anularPago=(pid)=>{if(!confirm("¿Anular este pago? Las semanas vuelven a pendiente."))return;upd(x=>{x.pagos=x.pagos.filter(p2=>p2.id!==pid);x.entregas.forEach(w=>{if(w.pagoId===pid){w.paid=false;w.fecha="";w.paidAt=null;w.pagoId=null}})})};
    const generarSemanas=()=>upd(x=>{const u=x.entregas.length?(x.entregas[x.entregas.length-1].unidades||0):10;lunesDelMes(year,month).forEach(l=>{if(!x.entregas.some(w=>w.desde===l))x.entregas.push({id:uid(),desde:l,unidades:u,paid:false,paidAt:null,fecha:"",pagoId:null,persist:true})})});
    const agregarSemana=()=>upd(x=>{const last=(x.entregas||[]).map(w=>w.desde).filter(Boolean).sort().pop();let nx="";if(last){const d0=new Date(last+"T12:00:00");d0.setDate(d0.getDate()+7);nx=ymd(d0)}x.entregas.push({id:uid(),desde:nx,unidades:x.entregas.length?(x.entregas[x.entregas.length-1].unidades||0):10,paid:false,paidAt:null,fecha:"",pagoId:null,persist:true})});
    const copiarConcepto=async(pg)=>{try{await navigator.clipboard.writeText(concepto(pg));setShotMsg("Concepto copiado")}catch(e){prompt("Copiá el concepto:",concepto(pg))}setTimeout(()=>setShotMsg(""),2500)};
    return{upd,ent,pagos,pu,selIds,selUnits,semanasTxt,pagoWeeks,concepto,registrarPago,anularPago,generarSemanas,agregarSemana,copiarConcepto,viSel,setViSel,viFechaPago,setViFechaPago};
  })();
  const shotViandas=(()=>{const{ent,pagos,pu,pagoWeeks}=V;return <div style={{position:"absolute",left:"-9999px",top:0}}>
        {pagos.map(pg=>{const ws=pagoWeeks(pg);const ppu=pg.precioUnit||pu;return <div key={pg.id} id={`shot-pago-${pg.id}`} style={{width:"420px",padding:"20px",background:"#fff",fontFamily:"var(--g)",color:"#1c2621"}}>
          <div style={{fontSize:"18px",fontWeight:700}}>Pago viandas · {fmtFecha(pg.fecha)}</div>
          <div style={{fontSize:"13px",color:"#3a423c",margin:"6px 0 10px"}}>Corresponde a: <b>{ws.map(semLbl).join(" y ")}</b></div>
          <table style={{width:"100%",fontSize:"13px",borderCollapse:"collapse"}}><thead><tr style={{color:"#6c756f",textAlign:"left"}}><th style={{padding:"4px 0"}}>Semana</th><th style={{textAlign:"right"}}>Unid.</th><th style={{textAlign:"right"}}>Precio</th><th style={{textAlign:"right"}}>Subtotal</th></tr></thead>
          <tbody>{ws.map(w=><tr key={w.id} style={{borderTop:"1px solid #e3ded1"}}><td style={{padding:"5px 0"}}>{semLbl(w)}</td><td style={{textAlign:"right"}}>{w.unidades||0}</td><td style={{textAlign:"right"}}>{fmtARS(ppu)}</td><td style={{textAlign:"right",fontWeight:600}}>{fmtARS((w.unidades||0)*ppu)}</td></tr>)}</tbody></table>
          <div style={{borderTop:"2px solid #17493a",marginTop:"8px",paddingTop:"8px",display:"flex",justifyContent:"space-between",fontWeight:700}}><span>Total transferido ({pg.unidades} unid.)</span><span>{fmtARS(pg.monto)}</span></div>
        </div>})}
        <div id="shot-viandas" style={{width:"420px",padding:"20px",background:"#fff",fontFamily:"var(--g)",color:"#1c2621"}}>
          <div style={{fontSize:"18px",fontWeight:700}}>Viandas · {MONTHS[month]} {year}</div>
          <div style={{fontSize:"12px",color:"#6c756f",margin:"4px 0 10px"}}>Precio por unidad: {fmtARS(pu)}{vi.nota?` · ${vi.nota}`:""}</div>
          <table style={{width:"100%",fontSize:"13px",borderCollapse:"collapse"}}><thead><tr style={{color:"#6c756f",textAlign:"left"}}><th style={{padding:"4px 0"}}>Semana</th><th style={{textAlign:"right"}}>Unid.</th><th style={{textAlign:"right"}}>Subtotal</th><th style={{textAlign:"center"}}>Estado</th></tr></thead>
          <tbody>{ent.map(w=><tr key={w.id} style={{borderTop:"1px solid #e3ded1"}}><td style={{padding:"5px 0"}}>{semLbl(w)}</td><td style={{textAlign:"right"}}>{w.unidades||0}</td><td style={{textAlign:"right",fontWeight:600}}>{fmtARS(M.costoVianda(w))}</td><td style={{textAlign:"center",color:w.paid?"#15803d":"#b45309"}}>{w.paid?`Abonada ${ddmm(w.fecha)}`:"Pendiente"}</td></tr>)}</tbody></table>
          <div style={{borderTop:"2px solid #17493a",marginTop:"8px",paddingTop:"8px",display:"flex",justifyContent:"space-between",fontWeight:700}}><span>Total ({viUnits} unid.)</span><span>{fmtARS(viTotal)}</span></div>
          <div style={{display:"flex",justifyContent:"space-between",fontSize:"12px",color:"#6c756f",marginTop:"4px"}}><span>Abonado / Pendiente</span><span>{fmtARS(viPagado)} / {fmtARS(viTotal-viPagado)}</span></div>
        </div>
      </div>})();
  const shotLimpieza=<div style={{position:"absolute",left:"-9999px",top:0}}><div id="shot-limpieza" style={{width:"420px",padding:"20px",background:"#fff",fontFamily:"var(--g)",color:"#1c2621"}}>
        <div style={{fontSize:"18px",fontWeight:700}}>Limpieza · {MONTHS[month]} {year}</div>
        {cl.agreement&&<div style={{fontSize:"11px",color:"#6c756f",whiteSpace:"pre-wrap",margin:"6px 0 10px"}}>{cl.agreement}</div>}
        <table style={{width:"100%",fontSize:"13px",borderCollapse:"collapse"}}><thead><tr style={{color:"#6c756f",textAlign:"left"}}><th style={{padding:"4px 0"}}>Semana</th><th style={{textAlign:"right"}}>Pago</th><th style={{textAlign:"right"}}>Transp.</th><th style={{textAlign:"right"}}>Total</th><th style={{textAlign:"center"}}>Estado</th></tr></thead>
        <tbody>{cl.weeks.map(w=><tr key={w.id} style={{borderTop:"1px solid #e3ded1"}}><td style={{padding:"5px 0"}}>{w.label}</td><td style={{textAlign:"right"}}>{fmtARS(w.pay)}</td><td style={{textAlign:"right"}}>{fmtARS(w.transport)}</td><td style={{textAlign:"right",fontWeight:600}}>{fmtARS((w.pay||0)+(w.transport||0))}</td><td style={{textAlign:"center",color:w.paid?"#15803d":"#b45309"}}>{w.paid?"Pagada":"Pendiente"}</td></tr>)}</tbody></table>
        <div style={{borderTop:"2px solid #17493a",marginTop:"8px",paddingTop:"8px",display:"flex",justifyContent:"space-between",fontWeight:700}}><span>Total del mes</span><span>{fmtARS(clAll)}</span></div>
        <div style={{display:"flex",justifyContent:"space-between",fontSize:"12px",color:"#6c756f",marginTop:"4px"}}><span>Pagado</span><span>{fmtARS(cl.weeks.filter(w=>w.paid).reduce((s,w)=>s+(w.pay||0)+(w.transport||0),0))}</span></div>
      </div></div>;

  const renderSection=(key)=>{
    switch(key){

    case "dollarRate": return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.dollarSign} title="Tipo de Cambio" sub={`Dólar de referencia para ${MONTHS[month]} ${year}`}/></div></div><NI value={data.dollarRate} prefix="ARS $" className="max-w-xs" onChange={v=>update(d=>{d.dollarRate=v;return d})}/></Card>;

    case "incomes": return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.trendUp} title="Ingresos" sub="Registro por persona"/></div></div>
      <div className="flex gap-2 mb-3 flex-wrap"><Badge color="green">Evelyn: {fmtARS(incEve)}</Badge><Badge color="blue">Lautaro: {fmtARS(incLau)}</Badge><Badge color="slate">Total: {fmtARS(totalInc)} ≈ {fmtUSD(toUSD(totalInc))}</Badge></div>
      <div ref={incRef} className="space-y-2">{data.incomes.map((inc,idx)=><div key={inc.id} className="flex flex-col sm:flex-row sm:items-center gap-1.5">
        <div className="flex items-center gap-1.5">
          <Grip/><PT value={inc.persist} onChange={()=>update(d=>{d.incomes[idx].persist=!d.incomes[idx].persist;return d})}/>
          <select value={inc.person} className="text-sm border border-slate-200 rounded-lg py-2 px-2 bg-slate-50 w-28 shrink-0" onChange={e=>update(d=>{d.incomes[idx].person=e.target.value;return d})}><option>Evelyn</option><option>Lautaro</option></select>
          <TI value={inc.description} placeholder="Descripción" className="flex-1 min-w-[100px]" onChange={v=>update(d=>{d.incomes[idx].description=v;return d})}/>
        </div>
        <div className="flex items-center gap-1.5 pl-6 sm:pl-0">
          <NI value={inc.amount} className="w-28 shrink-0" onChange={v=>update(d=>{d.incomes[idx].amount=v;return d})}/>
          {dr>0&&<span className="text-xs text-slate-400 w-16 text-right shrink-0">{fmtUSD(toUSD(inc.amount))}</span>}
          <button className="p-1 hover:bg-red-50 rounded-lg" onClick={()=>update(d=>{d.incomes=d.incomes.filter((_,i)=>i!==idx);return d})}>{I.trash({className:"w-4 h-4 text-red-400"})}</button>
        </div>
      </div>)}</div>
      <button className="mt-3 flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium" onClick={()=>update(d=>{d.incomes.push({id:uid(),person:"Lautaro",description:"",amount:0,persist:true});return d})}>{I.plus({className:"w-4 h-4"})} Agregar ingreso</button></Card>;

    case "expenses": return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.trendDown} title="Egresos Fijos / Variables" sub="Marcá solo los que no están incluidos en tarjetas"/></div></div>
      <div className="flex gap-2 mb-3 flex-wrap"><Badge color="red">Contabilizados: {fmtARS(totalExpC)}</Badge><Badge color="slate">Total: {fmtARS(totalExpAll)}</Badge></div>
      <div ref={expRef} className="space-y-2">{data.expenses.map((exp,idx)=><div key={exp.id}>
        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
          <div className="flex items-center gap-1 flex-wrap">
            <Grip/><PT value={exp.persist} onChange={()=>update(d=>{d.expenses[idx].persist=!d.expenses[idx].persist;return d})}/>
            <PayStatus status={exp.paymentStatus||0} onChange={()=>update(d=>{d.expenses[idx].paymentStatus=((d.expenses[idx].paymentStatus||0)+1)%3;return d})}/>
            <button className={`p-1.5 rounded-lg border transition shrink-0 ${exp.counted?"bg-blue-50 border-blue-300":"bg-slate-50 border-slate-200"}`} title={exp.counted?"Contabilizado":"No contabilizado"} onClick={()=>update(d=>{d.expenses[idx].counted=!d.expenses[idx].counted;return d})}>{exp.counted?I.check({className:"w-4 h-4 text-blue-600"}):I.xCircle({className:"w-4 h-4 text-slate-400"})}</button>
            {exp.paymentStatus===2&&<select value={exp.cardRef||""} title="Tarjeta del débito automático" className="text-xs border border-slate-200 rounded-lg py-2 px-1 bg-slate-50 shrink-0" style={{width:"6rem"}} onChange={e=>update(d=>{d.expenses[idx].cardRef=e.target.value;return d})}><option value="">Tarjeta…</option>{data.cards.map(c=><option key={c.id} value={c.name}>{c.name}</option>)}</select>}
            <TI value={exp.description} placeholder="Descripción" className="flex-1 min-w-[100px]" onChange={v=>update(d=>{d.expenses[idx].description=v;return d})}/>
          </div>
          <div className="flex items-center gap-1 pl-6 sm:pl-0">
            <TI value={exp.receiptNumber||""} placeholder="Nº comp." style={{width:"4.5rem"}} className="shrink-0 !text-xs" onChange={v=>update(d=>{d.expenses[idx].receiptNumber=v;return d})}/>
            <NI value={exp.amount} className="w-28 shrink-0" onChange={v=>update(d=>{d.expenses[idx].amount=v;return d})}/>
            {exp.link&&<a href={exp.link} target="_blank" rel="noopener" className="p-1 text-blue-500 hover:bg-blue-50 rounded-lg shrink-0">{I.extLink({className:"w-4 h-4"})}</a>}
            <div className="relative shrink-0">
              <button className="p-1 hover:bg-slate-100 rounded-lg" onClick={()=>{setLP(linkPopover===exp.id?null:exp.id);setLI(exp.link||"")}}>{I.dots({className:"w-4 h-4 text-slate-400"})}</button>
              {linkPopover===exp.id&&<><div className="popover-overlay" onClick={()=>setLP(null)}/><div className="absolute right-0 top-8 z-50 bg-white rounded-lg shadow-lg border border-slate-200 p-3 w-64"><p className="text-xs font-medium text-slate-600 mb-2">Link del servicio</p><div className="flex gap-2"><TI value={linkInput} placeholder="https://..." className="flex-1 !text-xs" onChange={setLI}/><button className="px-2 py-1 bg-blue-600 text-white text-xs rounded-lg hover:bg-blue-700" onClick={()=>{update(d=>{d.expenses[idx].link=linkInput;return d});setLP(null)}}>OK</button></div></div></>}
            </div>
            <button className="p-1 hover:bg-red-50 rounded-lg shrink-0" onClick={()=>update(d=>{d.expenses=d.expenses.filter((_,i)=>i!==idx);return d})}>{I.trash({className:"w-4 h-4 text-red-400"})}</button>
          </div>
        </div>
      </div>)}</div>
      <button className="mt-3 flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium" onClick={()=>update(d=>{d.expenses.push({id:uid(),description:"",amount:0,counted:true,persist:true,link:"",receiptNumber:"",paymentStatus:0});return d})}>{I.plus({className:"w-4 h-4"})} Agregar egreso</button></Card>;

    case "cards": return <div key={key} className="space-y-4">
      <div className="flex items-center justify-between"><div className="flex items-center gap-2"><Grip section/><div className=" flex items-center gap-2"><div className="p-1.5 bg-blue-50 rounded-lg">{I.creditCard({className:"w-4 h-4 text-blue-600"})}</div><h3 className="text-slate-800" style={{fontSize:"15px",fontWeight:600,letterSpacing:"-.01em"}}>Tarjetas de crédito</h3></div></div>
        <button className="flex items-center gap-1.5 text-sm text-blue-600 font-medium" onClick={()=>update(d=>{d.cards.push({id:uid(),name:`Tarjeta ${d.cards.length+1}`,totalResumen:0,paid:false,persist:true,deductions:[{id:uid(),responsible:"",amount:0,persist:true}]});return d})}>{I.plus({className:"w-4 h-4"})} Nueva tarjeta</button></div>
      {cardSum.map((card,cIdx)=>{const exp=expandedCards[card.id]!==false;return<Card key={card.id}>
        <div className="flex items-center justify-between cursor-pointer" onClick={()=>toggleCard(card.id)}>
          <div className="flex items-center gap-2 min-w-0 flex-1"><PT value={card.persist} onChange={()=>update(d=>{d.cards[cIdx].persist=!d.cards[cIdx].persist;return d})}/>{I.creditCard({className:"w-4 h-4 text-slate-500 shrink-0"})}<input type="text" value={card.name} className="font-semibold text-sm text-slate-800 bg-transparent border-none outline-none focus:underline min-w-0 flex-1 truncate" placeholder="Nombre" onClick={e=>e.stopPropagation()} onChange={e=>update(d=>{d.cards[cIdx].name=e.target.value;return d})}/><Badge color={card.realCost>0?"red":"green"}><span className="whitespace-nowrap">Real: {fmtARS(card.realCost)}</span></Badge></div>
          <div className="flex items-center gap-2 shrink-0"><button className={`text-xs px-2 py-1 rounded-lg border transition ${card.paid?"bg-emerald-50 border-emerald-300 text-emerald-600":"bg-slate-50 border-slate-200 text-slate-400"}`} title={card.paid?(card.paidAt?`Pagada ${new Date(card.paidAt).toLocaleDateString("es-AR")}`:"Pagada"):"No pagada"} onClick={e=>{e.stopPropagation();update(d=>{d.cards[cIdx].paid=!d.cards[cIdx].paid;d.cards[cIdx].paidAt=d.cards[cIdx].paid?new Date().toISOString():null;return d})}}>{card.paid?"✓ Pagada":"No pagada"}</button><button className="p-1 hover:bg-red-50 rounded" onClick={e=>{e.stopPropagation();update(d=>{d.cards=d.cards.filter((_,i)=>i!==cIdx);return d})}}>{I.trash({className:"w-3.5 h-3.5 text-red-400"})}</button>{exp?I.chevUp({className:"w-4 h-4 text-slate-400"}):I.chevDown({className:"w-4 h-4 text-slate-400"})}</div></div>
        {exp&&<div className="mt-4 space-y-4">
          <div><label className="text-xs font-medium text-slate-500 mb-1 block">Total del Resumen</label><NI value={card.totalResumen} className="max-w-xs" onChange={v=>update(d=>{d.cards[cIdx].totalResumen=v;return d})}/></div>
          <div className="flex items-center gap-2 flex-wrap">{(()=>{const cst=card.commissionStatus||(card.commissionBonified?"yes":"pending");const cfg={pending:{cls:"bg-amber-50 border-amber-300 text-amber-700",txt:"¿Comisión bonificada?"},yes:{cls:"bg-emerald-50 border-emerald-300 text-emerald-600",txt:"✓ Comisión bonificada"},no:{cls:"bg-red-50 border-red-300 text-red-600",txt:"✗ Comisión NO bonificada"}}[cst];const nxt={pending:"yes",yes:"no",no:"pending"}[cst];return <><button className={`text-xs px-2 py-1 rounded-lg border transition ${cfg.cls}`} title="Tocá para cambiar: sin revisar → bonificada → no bonificada" onClick={()=>update(d=>{const c=d.cards[cIdx];c.commissionStatus=nxt;c.commissionBonified=(nxt==="yes");c.commissionBonifiedAt=nxt==="yes"?new Date().toISOString():null;return d})}>{cfg.txt}</button>{cst==="yes"&&<div className="flex items-center gap-1"><span className="text-xs text-slate-400">Monto</span><NI value={card.commissionBonusARS||0} className="w-28" onChange={v=>update(d=>{d.cards[cIdx].commissionBonusARS=v;return d})}/></div>}</>;})()}</div>
          <div className="flex items-center gap-2 flex-wrap"><label className="text-xs font-medium text-slate-500">Vencimiento</label><input type="date" value={card.dueDate||""} className="text-sm border border-slate-200 rounded-lg py-1.5 px-2 bg-slate-50 outline-none" onChange={e=>update(d=>{d.cards[cIdx].dueDate=e.target.value;return d})}/>{card.dueDate&&<a href={gcalDueUrl(card,gcalUser,gcalSrc)} target="_blank" rel="noopener" className="flex items-center gap-1 text-xs text-blue-600 hover:underline">{I.extLink({className:"w-3.5 h-3.5"})} Agendar vencimiento</a>}</div>
          <div><label className="text-xs font-medium text-slate-500 mb-2 block">Deducciones de Terceros <span className="text-slate-400">({fmtARS(card.totalDed)})</span></label>
            <div className="space-y-2">{data.cards[cIdx].deductions.map((ded,dIdx)=><div key={ded.id} className="flex items-center gap-1.5"><PT value={ded.persist} onChange={()=>update(d=>{d.cards[cIdx].deductions[dIdx].persist=!d.cards[cIdx].deductions[dIdx].persist;return d})}/><TI value={ded.responsible} placeholder="Responsable" className="flex-1" onChange={v=>update(d=>{d.cards[cIdx].deductions[dIdx].responsible=v;return d})}/><NI value={ded.amount} className="w-28 shrink-0" onChange={v=>update(d=>{d.cards[cIdx].deductions[dIdx].amount=v;return d})}/><button className="p-1 hover:bg-red-50 rounded-lg" onClick={()=>update(d=>{d.cards[cIdx].deductions=d.cards[cIdx].deductions.filter((_,i)=>i!==dIdx);return d})}>{I.trash({className:"w-4 h-4 text-red-400"})}</button></div>)}</div>
            <button className="mt-2 flex items-center gap-1 text-xs text-blue-600 font-medium" onClick={()=>update(d=>{d.cards[cIdx].deductions.push({id:uid(),responsible:"",amount:0,persist:true});return d})}>{I.plus({className:"w-3.5 h-3.5"})} Agregar deducción</button></div>
          <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1"><div className="flex justify-between"><span className="text-slate-500">Total Resumen</span><span className="font-medium">{fmtARS(card.totalResumen)}</span></div><div className="flex justify-between"><span className="text-slate-500">− Deducciones</span><span className="font-medium text-amber-600">−{fmtARS(card.totalDed)}</span></div><div className="border-t border-slate-200 pt-1 flex justify-between"><span className="text-slate-700 font-semibold">= Gasto Real Pareja</span><span className="font-bold text-red-600">{fmtARS(card.realCost)}</span></div></div>
          <div><label className="text-xs font-medium text-slate-500 mb-1 block">Resumen de la tarjeta</label>
            <input type="file" style={{display:"none"}} ref={el=>cardFileRefs.current[card.id]=el} onChange={e=>{Array.from(e.target.files||[]).forEach(f=>uploadCardFile(cIdx,f));e.target.value=""}}/>
            <button className={`mb-2 flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-lg transition ${uploading?"bg-slate-100 text-slate-400":"bg-blue-600 text-white hover:bg-blue-700"}`} disabled={uploading} onClick={()=>cardFileRefs.current[card.id]&&cardFileRefs.current[card.id].click()}>{I.upload({className:"w-3.5 h-3.5"})} {uploading?"Subiendo...":"Subir resumen"}</button>
            {(card.files||[]).length>0?<div className="space-y-1">{(card.files||[]).map(fn=>{const cs=convStatus[fn];const meta=periodFiles.find(f=>f.name===fn);return <div key={fn}>
              <div className="flex items-center gap-2 text-xs py-1 px-2 rounded-lg hover:bg-slate-50">
                <a href={fileUrl(fn)} target="_blank" rel="noopener" className="flex items-center gap-1.5 flex-1 text-blue-600 hover:underline min-w-0">{I.file({className:"w-3.5 h-3.5 shrink-0"})}<span className="truncate">{fn}</span></a>
                {meta&&meta.metadata&&meta.metadata.size?<span className="text-slate-400 shrink-0">{(meta.metadata.size/1024).toFixed(0)}KB</span>:null}
                {cs&&cs.status==="processing"&&<Badge color="amber">Convirtiendo…</Badge>}
                {cs&&cs.status==="done"&&<button onClick={()=>setOpenMd(openMd===fn?null:fn)}><Badge color="green">{openMd===fn?"Ocultar":"Ver texto"}</Badge></button>}
                {cs&&cs.status==="error"&&<Badge color="red">Error</Badge>}
                <button className="p-1 hover:bg-red-50 rounded" onClick={()=>deleteCardFile(cIdx,fn)}>{I.trash({className:"w-3.5 h-3.5 text-red-400"})}</button>
              </div>
              {openMd===fn&&cs&&cs.markdown&&<pre className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 mt-1 mb-2 whitespace-pre-wrap max-h-96 overflow-y-auto">{cs.markdown}</pre>}
            </div>})}</div>:<p className="text-xs text-slate-400">Sin resumen subido a esta tarjeta.</p>}
          </div>
        </div>}</Card>})}
    </div>;

    case "consumosDashboard": {
      const rowsD=M.tarjetas.map(t=>({...t,totalD:t.total,limiteD:t.limite,pctD:t.limite>0?Math.min(100,t.total/t.limite*100):null}));
      const totalMesD=M.totTarjetas;const transfTotalD=M.totCuentas;const totalGeneralD=M.gastado;
      const transfD=M.cuentas.map(m=>({id:m.id,fecha:m.dia,desc:m.nombre,monto:m.monto,cuenta:`${m.cuenta} ${m.titular}`,categoria:m.categoria,tipo:m.tipo,titular:m.titular})).sort((a,b)=>b.fecha.localeCompare(a.fecha));
      const transfPorCuentaD={};transfD.forEach(m=>{transfPorCuentaD[m.cuenta]=(transfPorCuentaD[m.cuenta]||0)+m.monto});
      const transfSinCatD=transfD.filter(m=>!m.categoria);
      const catListD=M.categorias.filter(x=>x.monto>0).map(x=>[x.k,x.monto]);const CAT_LBL={...CATEGORIAS,...Object.fromEntries(M.categorias.map(x=>[x.k,x.nombre]))};
      const catMaxD=catListD.length?catListD[0][1]:0;
      const titListD=M.titulares.filter(x=>x.monto>0).map(x=>[x.k,x.monto]);const titTotD=titListD.reduce((s,[,v])=>s+v,0);
      const puntD=M.puntuales;
      const pendLimpD=M.limpiezaPend;
      const pendViD=M.viandasPend;
      const pendExpD=data.expenses.filter(e=>e.counted&&!e.paymentStatus).reduce((s,e)=>s+(e.amount||0),0);
      const comprometidoD=pendLimpD+pendViD+pendExpD;
      const limiteTotalD=M.limite;
      const proyeccionD=M.proyeccion;
      const netoProyD=proyeccionD!=null?totalInc-proyeccionD:null;
      const netoD=totalInc-totalGeneralD;
      const nomL4=Object.fromEntries(M.tarjetas.filter(t=>t.l4).map(t=>[t.l4,t.nombre]));
      const feedD=M.pareja.map(m=>({fecha:m.hora?m.fecha:m.dia,desc:m.nombre,monto:m.monto,tarjeta:m.cuenta||nomL4[m.l4]||"",titular:m.titular,categoria:m.medio==="reintegro"?(m.categoria||"reintegro"):m.categoria,auto:true}));
      M.tarjetas.forEach(t=>{t.manuales.forEach(m=>feedD.push({fecha:m.fecha,desc:m.desc,monto:m.monto,tarjeta:t.nombre}));t.cuotasMes.forEach(c=>feedD.push({fecha:`${pk}-01`,desc:`${c.detalle} · cuota ${c.num}/${c.total}`,monto:c.monto,tarjeta:t.nombre}))});
      feedD.sort((a,b)=>new Date(b.fecha)-new Date(a.fecha));
      const feedSinCatD=feedD.filter(m=>m.auto&&!m.categoria);
      const feedTopD=feedSoloSinCat?feedSinCatD:feedD;
      return <Card key={key}>
        <div className="flex items-center gap-2 mb-4"><Grip section/><div className=" flex-1"><ST icon={I.trendUp} title="Dashboard Consumos" sub="Panorama en tiempo real: tarjetas + transferencias + egresos fijos/manuales"/></div></div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
          <div className="bg-slate-50 rounded-xl p-3"><div className="text-xs text-slate-500 mb-1">Total general del mes</div><div className="text-lg font-bold text-slate-800">{fmtARS(totalGeneralD)}</div></div>
          {proyeccionD!=null&&<div className="bg-blue-50 rounded-xl p-3"><div className="text-xs text-blue-600 mb-1">Proyección fin de mes</div><div className="text-lg font-bold text-blue-700">{fmtARS(proyeccionD)}</div></div>}
          <div className="bg-slate-50 rounded-xl p-3"><div className="text-xs text-slate-500 mb-1">Ingresos</div><div className="text-lg font-bold text-slate-800">{fmtARS(totalInc)}</div></div>
          <div className={`rounded-xl p-3 ${netoD<0?"bg-red-50":"bg-emerald-50"}`}><div className={`text-xs mb-1 ${netoD<0?"text-red-600":"text-emerald-600"}`}>Neto (ingresos − egresos)</div><div className={`text-lg font-bold ${netoD<0?"text-red-700":"text-emerald-700"}`}>{fmtARS(netoD)}</div></div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          <div className="bg-slate-50 rounded-xl p-3"><div className="text-xs text-slate-500 mb-1">Consumo con tarjeta{M.totReintegros>0?` (volvieron ${fmtARS(M.totReintegros)})`:""}</div><div className="text-base font-semibold text-slate-700">{fmtARS(totalMesD)}</div></div>
          <div className="bg-slate-50 rounded-xl p-3"><div className="text-xs text-slate-500 mb-1">Transferencias y QR</div><div className="text-base font-semibold text-slate-700">{fmtARS(transfTotalD)}</div></div>
          <div className="bg-slate-50 rounded-xl p-3"><div className="text-xs text-slate-500 mb-1">Fijos + limpieza + viandas</div><div className="text-base font-semibold text-slate-700">{fmtARS(totalExpC+viTotal+clAll)}</div></div>
          <div className={`rounded-xl p-3 ${comprometidoD>0?"bg-amber-50":"bg-slate-50"}`}><div className="text-xs text-slate-500 mb-1">Falta pagar (comprometido)</div><div className="text-base font-semibold text-slate-700">{fmtARS(comprometidoD)}</div></div>
          {netoProyD!=null&&<div className={`rounded-xl p-3 ${netoProyD<0?"bg-red-50":"bg-emerald-50"}`}><div className={`text-xs mb-1 ${netoProyD<0?"text-red-600":"text-emerald-600"}`}>Neto proyectado fin de mes</div><div className={`text-base font-semibold ${netoProyD<0?"text-red-700":"text-emerald-700"}`}>{fmtARS(netoProyD)}</div></div>}
          {limiteTotalD>0&&<div className="bg-slate-50 rounded-xl p-3"><div className="text-xs text-slate-500 mb-1">Límite total tarjetas</div><div className="text-base font-semibold text-slate-700">{fmtARS(limiteTotalD)}</div></div>}
          {limiteTotalD>0&&<div className={`rounded-xl p-3 ${(limiteTotalD-totalMesD)<0?"bg-red-50":"bg-slate-50"}`}><div className="text-xs text-slate-500 mb-1">Disponible tarjetas</div><div className="text-base font-semibold text-slate-700">{fmtARS(limiteTotalD-totalMesD)}</div></div>}
        </div>

        <label className="text-xs font-medium text-slate-500 mb-2 block">Consumo por tarjeta</label>
        <div className="space-y-2 mb-5">{rowsD.filter(r=>r.totalD>0||r.limiteD>0).map(r=>{
          const barColor=r.pctD==null?"bg-slate-300":r.pctD<70?"bg-emerald-500":r.pctD<95?"bg-amber-500":"bg-red-500";
          const widthPct=r.pctD!=null?r.pctD:(totalMesD>0?Math.min(100,(r.totalD/totalMesD)*100):0);
          return <div key={r.id}>
            <div className="flex items-center justify-between text-xs mb-1"><span className="text-slate-600 font-medium">{r.nombre}</span><span className="text-slate-500">{fmtARS(r.totalD)}{r.limiteD>0&&` / ${fmtARS(r.limiteD)}`}</span></div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden"><div className={`h-full ${barColor} rounded-full`} style={{width:`${widthPct}%`}}/></div>
          </div>;
        })}</div>

        <div className="grid sm:grid-cols-2 gap-5 mb-5">
          <div>
            <label className="text-xs font-medium text-slate-500 mb-2 block">Consumo por titular</label>
            <div className="space-y-2">{titListD.map(([k,v])=><div key={k}>
              <div className="flex items-center justify-between text-xs mb-1"><span className="text-slate-600 font-medium">{k}</span><span className="text-slate-500">{fmtARS(v)} · {titTotD>0?Math.round(v/titTotD*100):0}%</span></div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden"><div className={`h-full rounded-full ${k==="Eve"?"bg-fuchsia-400":k==="Lauti"?"bg-sky-500":"bg-slate-400"}`} style={{width:`${titTotD>0?v/titTotD*100:0}%`}}/></div>
            </div>)}</div>
            {puntD>0&&<div className="text-xs text-slate-500 mt-3">Incluye {fmtARS(puntD)} de gastos puntuales/vacaciones (no se extrapolan en la proyección).</div>}
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 mb-2 block">Consumo por categoría</label>
            <div className="space-y-1.5">{catListD.map(([k,v])=><div key={k}>
              <div className="flex items-center justify-between text-xs mb-0.5"><span className={k==="__sin"?"text-amber-600 font-medium":"text-slate-600"}>{CAT_LBL[k]||k.replace(/_/g," ")}</span><span className="text-slate-500">{fmtARS(v)}</span></div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden"><div className={`h-full rounded-full ${k==="__sin"?"bg-amber-400":k==="__otros"?"bg-slate-300":"bg-indigo-400"}`} style={{width:`${catMaxD>0?v/catMaxD*100:0}%`}}/></div>
            </div>)}</div>
          </div>
        </div>

        <div className="mb-5">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-medium text-slate-500">Consumos vía transferencias y QR · {transfD.length} mov.</label>
            <span className="text-xs text-slate-500">{Object.entries(transfPorCuentaD).map(([c,v])=>`${c}: ${fmtARS(v)}`).join(" · ")}</span>
          </div>
          {transfSinCatD.length>0&&<div className="text-xs text-amber-700 bg-amber-50 rounded-lg px-2 py-1 mb-2">{transfSinCatD.length} sin categorizar · {fmtARS(transfSinCatD.reduce((s,m)=>s+m.monto,0))}</div>}
          {transfD.length===0&&<div className="text-xs text-slate-400">Sin transferencias cargadas este mes (Personal Pay / NX).</div>}
          {transfD.length>0&&<div className="max-h-72 overflow-y-auto border border-slate-100 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 sticky top-0"><tr><th className="text-left font-medium px-2 py-1.5">Fecha</th><th className="text-left font-medium px-2 py-1.5">A quién</th><th className="text-left font-medium px-2 py-1.5 hidden sm:table-cell">Cuenta</th><th className="text-left font-medium px-2 py-1.5">Categoría</th><th className="text-right font-medium px-2 py-1.5">Monto</th></tr></thead>
              <tbody>{transfD.map(m=><tr key={m.id} className="border-t border-slate-100">
                <td className="px-2 py-1 text-slate-400 whitespace-nowrap">{(m.fecha||"").split("-").reverse().join("/")}</td>
                <td className="px-2 py-1 text-slate-700">{m.desc}{m.tipo==="qr"&&<span className="text-slate-400"> · QR</span>}</td>
                <td className="px-2 py-1 text-slate-500 hidden sm:table-cell whitespace-nowrap">{m.cuenta}</td>
                <td className="px-2 py-1">{m.categoria?<span className="text-slate-600">{m.categoria.replace(/_/g," ")}</span>:<span className="text-amber-600">sin categoría</span>}</td>
                <td className="px-2 py-1 text-right font-medium text-slate-700 whitespace-nowrap">{fmtARS(m.monto)}</td>
              </tr>)}</tbody>
            </table>
          </div>}
        </div>

        <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
          <label className="text-xs font-medium text-slate-500">Últimos movimientos · {feedD.length}</label>
          <div className="flex items-center gap-1 text-xs">
            <button onClick={()=>setFeedSoloSinCat(false)} className={`px-2.5 py-1 rounded-lg ${!feedSoloSinCat?"bg-slate-700 text-white":"bg-slate-100 text-slate-600"}`}>Todos</button>
            <button onClick={()=>setFeedSoloSinCat(true)} className={`px-2.5 py-1 rounded-lg ${feedSoloSinCat?"bg-amber-500 text-white":"bg-amber-50 text-amber-700"}`}>Sin categorizar · {feedSinCatD.length} · {fmtARS(feedSinCatD.reduce((s,m)=>s+m.monto,0))}</button>
          </div>
        </div>
        <div className="max-h-96 overflow-y-auto space-y-1">
          {feedTopD.length===0&&<div className="text-xs text-slate-400">{feedSoloSinCat?"Nada sin categorizar. 👌":"Sin movimientos todavía este mes."}</div>}
          {feedTopD.map((m,i)=><div key={i} className={`flex items-center gap-2 text-xs py-1 border-b border-slate-100 last:border-0 ${m.auto&&!m.categoria?"bg-amber-50/60":""}`}><span className="text-slate-400 shrink-0 w-28">{(m.fecha||"").length>10?new Date(m.fecha).toLocaleString("es-AR",{timeZone:"America/Argentina/Buenos_Aires",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:false}):(m.fecha||"").slice(0,10).split("-").reverse().join("/")}</span><span className="flex-1 truncate text-slate-600">{m.desc}</span>{m.auto&&<span className={`shrink-0 text-[11px] px-1.5 py-0.5 rounded ${m.categoria?"bg-slate-100 text-slate-500":"bg-amber-100 text-amber-700"}`}>{m.categoria?(CAT_LBL[m.categoria]||m.categoria.replace(/_/g," ")):"sin categoría"}</span>}<span className="text-slate-400 shrink-0 hidden sm:inline">{m.tarjeta}{m.titular&&m.titular!=="Sin asignar"&&!(m.tarjeta||"").includes(m.titular)?` (${m.titular})`:""}</span><span className="font-medium text-slate-700 shrink-0">{fmtARS(m.monto)}</span></div>)}
        </div>
      </Card>;
    }

    case "asignacion": {
      const ASIG={pareja:{l:"Pareja",c:"green",b:"bg-emerald-600 hover:bg-emerald-700"},coraz:{l:"CORAZ",c:"blue",b:"bg-blue-600 hover:bg-blue-700"},excluido:{l:"Excluir",c:"slate",b:"bg-slate-500 hover:bg-slate-600"},pendiente:{l:"Pendiente",c:"amber",b:""}};
      const tot={pareja:0,coraz:0,excluido:0,pendiente:0};const cnt={pareja:0,coraz:0,excluido:0,pendiente:0};
      const asigRows=filas.pk===pk?filas.rows:[];asigRows.forEach(r=>{const k=r.asignacion||"pendiente";tot[k]+=Number(r.amount||0);cnt[k]++});
      const lista=asigVerTodos?asigRows:asigRows.filter(r=>r.asignacion==="pendiente");
      const srcLbl=r=>r.source==="mercado_pago"?(r.card_last4?`MP · tarj. ${r.card_last4}`:"MP · saldo"):r.source==="notificacion_galicia"?`Galicia${r.card_last4?" · "+r.card_last4:""}`:r.source==="notificacion_bbva"?`BBVA${r.card_last4?" · "+r.card_last4:""}`:r.source==="personal_pay"?"Personal Pay":r.source==="naranja_x"?"NX Eve":r.source;
      return <Card key={key}>
        <div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.zap} title="Asignar Movimientos" sub="Todo lo que sale: vos decidís si es de la pareja, de CORAZ o se excluye"/></div></div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
          {["pendiente","pareja","coraz","excluido"].map(k=><div key={k} className={`rounded-xl p-3 ${k==="pendiente"&&cnt[k]>0?"bg-amber-50":"bg-slate-50"}`}><div className="text-xs text-slate-500 mb-1">{k==="excluido"?"Excluido":ASIG[k].l} · {cnt[k]}</div><div className="text-base font-semibold text-slate-800">{fmtARS(tot[k])}</div></div>)}
        </div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-medium text-slate-500">{asigVerTodos?"Todos los movimientos del mes":`Por asignar (${cnt.pendiente})`}</label>
          <button className="text-xs text-blue-600 font-medium" onClick={()=>setAsigVerTodos(v=>!v)}>{asigVerTodos?"Ver solo pendientes":"Ver todos / reasignar"}</button>
        </div>
        {lista.length===0&&<div className="text-xs text-slate-400 py-2">{asigVerTodos?"Sin movimientos este mes.":"Nada pendiente. 👌"}</div>}
        <div className="space-y-2 max-h-[32rem] overflow-y-auto">{lista.map(r=>{
          const a=r.asignacion||"pendiente";
          return <div key={r.id} className="border border-slate-200 rounded-lg p-2.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400 shrink-0">{(r.date_created||"").slice(0,10).split("-").reverse().join("/")}</span>
              <span className="text-slate-400 shrink-0">{srcLbl(r)}</span>
                            {r.source==="mercado_pago"&&r.source_id&&<a href={`https://www.mercadopago.com.ar/activities?q=${r.source_id}`} target="_blank" rel="noopener" className="flex items-center gap-1 text-blue-600 hover:underline shrink-0">{I.extLink({className:"w-3 h-3"})} Ver en MP</a>}
              <span className="flex-1"/>
              <Badge color={ASIG[a].c}>{a==="excluido"?"Excluido":ASIG[a].l}</Badge>
              <span className="font-semibold text-slate-800 shrink-0">{fmtARS(r.amount)}</span>
            </div>
            <div className="text-sm text-slate-700 mt-1 break-words">{r.description||"(sin descripción)"}</div>
            <div className="text-xs text-slate-400 mt-0.5 break-words">{r.motivo}{r.contraparte&&r.contraparte.startsWith("mp:")?` · cuenta ${r.contraparte.slice(3)}`:""}</div>
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              {["pareja","coraz","excluido"].map(k=><button key={k} disabled={asigBusy===r.id||a===k} onClick={()=>asignar(r,k)} className={`text-xs text-white font-medium px-3 py-1.5 rounded-lg ${ASIG[k].b} disabled:opacity-40`}>{ASIG[k].l}</button>)}
              <label className="flex items-center gap-1 text-xs text-slate-500 ml-1"><input type="checkbox" checked={!!asigRecordar[r.id]} onChange={e=>setAsigRecordar(p=>({...p,[r.id]:e.target.checked}))}/>Recordar esta cuenta</label>
              {asigRecordar[r.id]&&<input value={asigEtiq[r.id]||""} placeholder="¿Quién es? (ej: proveedor X)" className="text-xs border border-slate-200 rounded-lg py-1 px-2 flex-1 min-w-[140px]" onChange={e=>setAsigEtiq(p=>({...p,[r.id]:e.target.value}))}/>}
            </div>
          </div>})}</div>
      </Card>;
    }

    case "consumosTiempoReal": {
      const rows=M.tarjetas.map(t=>({...t,autoTotal:t.totAutos,manualTotal:t.totManual,cuotasArr:t.cuotasMes.map(c=>({detalle:c.detalle,cuota_actual:c.num,cuota_total:c.total,monto:c.monto})),cuotaMes:t.totCuotas,disponible:t.limite>0?t.limite-t.total:null,autos:t.autos.map(m=>({id:m.id,fecha:m.hora?m.fecha:m.dia+"T12:00:00",desc:m.desc,monto:m.monto,cuota:m.cuota}))}));
      const autoUnmatched=M.sinTarjeta.map(m=>({id:m.id,fecha:m.fecha,desc:m.desc,monto:m.monto}));
      const totalMes=M.totTarjetas;
      const limiteTotal=rows.reduce((s,r)=>s+(r.limite||0),0);
      const unmatchedTotal=M.totSinTarjeta;
      return <Card key={key}>
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
          <div className="flex items-center gap-2"><Grip section/><div className=""><ST icon={I.creditCard} title="Consumos en Tiempo Real" sub="Automático (avisos de los bancos y Mercado Pago) + carga manual"/></div></div>
          <button disabled={syncing} className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition shrink-0 ${syncing?"bg-slate-100 text-slate-400":"bg-blue-600 text-white hover:bg-blue-700"}`} onClick={runSyncNow}>{I.download({className:"w-3.5 h-3.5"})} {syncing?"Sincronizando...":"Sincronizar ahora"}</button>
        </div>
        <div className="flex gap-2 mb-3 flex-wrap">
          <Badge color="slate">Total del mes: {fmtARS(totalMes)}</Badge>
          {rows.some(r=>r.manualUSD)&&<Badge color="blue">Subtotal USD: {fmtUSD(rows.reduce((s,r)=>s+(r.manualUSD||0),0))}</Badge>}
          {limiteTotal>0&&<Badge color="blue">Límite total: {fmtARS(limiteTotal)}</Badge>}
          {limiteTotal>0&&<Badge color={(limiteTotal-totalMes)<0?"red":"green"}>Disponible total: {fmtARS(limiteTotal-totalMes)}</Badge>}
          {unmatchedTotal>0&&<Badge color="amber">Sin asignar a ninguna tarjeta: {fmtARS(unmatchedTotal)}</Badge>}
          {lastSync&&<Badge color="green">Última sync manual: {lastSync.toLocaleTimeString("es-AR")}</Badge>}
        </div>
        <div className="space-y-2">{rows.map((t,idx)=>{const exp=expandedRT[t.id]!==false;return<div key={t.id} className="border border-slate-200 rounded-lg p-3">
          <div className="flex items-center gap-2 flex-wrap cursor-pointer" onClick={()=>toggleRT(t.id)}>
            <TI value={t.nombre} placeholder="Nombre de la tarjeta" className="flex-1 min-w-[140px]" onClick={e=>e.stopPropagation()} onChange={v=>update(d=>{if(!d.consumosTiempoReal)d.consumosTiempoReal={tarjetas:DEFAULT_TARJETAS_RT()};d.consumosTiempoReal.tarjetas[idx].nombre=v;return d})}/>
            <TI value={t.last4} placeholder="Últ. 4" style={{width:"4.5rem"}} onClick={e=>e.stopPropagation()} onChange={v=>update(d=>{if(!d.consumosTiempoReal)d.consumosTiempoReal={tarjetas:DEFAULT_TARJETAS_RT()};d.consumosTiempoReal.tarjetas[idx].last4=v.toUpperCase().replace(/[^0-9A-Z]/g,"").slice(0,4);return d})}/>
            <div onClick={e=>e.stopPropagation()} className="w-32 shrink-0"><NI value={t.limite} placeholder="Límite" onChange={v=>update(d=>{if(!d.consumosTiempoReal)d.consumosTiempoReal={tarjetas:DEFAULT_TARJETAS_RT()};d.consumosTiempoReal.tarjetas[idx].limite=v;return d})}/></div>
            <div onClick={e=>e.stopPropagation()} className="w-24 shrink-0 flex items-center gap-1"><span className="text-xs text-slate-400">US$</span><NI value={t.manualUSD||0} placeholder="USD" onChange={v=>update(d=>{if(!d.consumosTiempoReal)d.consumosTiempoReal={tarjetas:DEFAULT_TARJETAS_RT()};d.consumosTiempoReal.tarjetas[idx].manualUSD=v;return d})}/></div>
            <Badge color="slate">Total: {fmtARS(t.total)}</Badge>
            {t.limite>0&&<Badge color={t.disponible<0?"red":"green"}>Disp: {fmtARS(t.disponible)}</Badge>}
            <button className="p-1 hover:bg-red-50 rounded-lg shrink-0" onClick={e=>{e.stopPropagation();if(!confirm(`¿Borrar la tarjeta "${t.nombre}"? Esta acción no se puede deshacer.`))return;update(d=>{if(!d.consumosTiempoReal)d.consumosTiempoReal={tarjetas:DEFAULT_TARJETAS_RT()};d.consumosTiempoReal.tarjetas=d.consumosTiempoReal.tarjetas.filter((_,i)=>i!==idx);return d})}}>{I.trash({className:"w-4 h-4 text-red-400"})}</button>
            {exp?I.chevUp({className:"w-4 h-4 text-slate-400"}):I.chevDown({className:"w-4 h-4 text-slate-400"})}
          </div>
          {exp&&<div className="mt-3 border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100">
            {t.cuotasArr.map((c,cIdx)=><div key={"cuota"+cIdx} className="bg-blue-50 px-2.5 py-2">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-0.5"><span>Cuota {c.cuota_actual}/{c.cuota_total}</span><span className="font-semibold text-slate-700">{fmtARS(c.monto)}</span></div>
              <div className="text-sm text-slate-700 break-words">{c.detalle}</div>
            </div>)}
            {t.autos.map(m=><div key={m.id} className="px-2.5 py-2">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-0.5"><span>{new Date(m.fecha).toLocaleDateString("es-AR")}{m.cuota&&m.cuota!=="—"?` · ${m.cuota}`:""}</span><span className="font-semibold text-slate-700">{fmtARS(m.monto)}</span></div>
              <div className="text-sm text-slate-600 break-words">{m.desc}</div>
            </div>)}
            {t.manuales.map((m,mIdx)=><div key={m.id} className="bg-amber-50 px-2.5 py-2">
              <div className="flex items-center gap-1.5 mb-1.5">
                <input type="date" value={m.fecha||""} className="text-xs border border-slate-200 rounded-lg py-1.5 px-1.5 bg-white shrink-0" onChange={e=>update(d=>{d.consumosTiempoReal.tarjetas[idx].manuales[mIdx].fecha=e.target.value;return d})}/>
                <TI value={m.cuota||""} placeholder="x/x" className="w-14 text-center shrink-0" onChange={v=>update(d=>{d.consumosTiempoReal.tarjetas[idx].manuales[mIdx].cuota=v;return d})}/>
                <div className="flex-1"/>
                <NI value={m.monto} className="w-28 shrink-0" onChange={v=>update(d=>{d.consumosTiempoReal.tarjetas[idx].manuales[mIdx].monto=v;return d})}/>
                <button className="p-1 hover:bg-red-50 rounded-lg shrink-0" onClick={()=>{if(!confirm("¿Borrar este consumo cargado a mano?"))return;update(d=>{d.consumosTiempoReal.tarjetas[idx].manuales=d.consumosTiempoReal.tarjetas[idx].manuales.filter((_,j)=>j!==mIdx);return d})}}>{I.trash({className:"w-4 h-4 text-red-400"})}</button>
              </div>
              <TI value={m.desc} placeholder="Descripción" className="w-full" onChange={v=>update(d=>{d.consumosTiempoReal.tarjetas[idx].manuales[mIdx].desc=v;return d})}/>
            </div>)}
          </div>}
          {exp&&t.autos.length===0&&t.cuotasArr.length===0&&t.manuales.length===0&&<p className="text-xs text-slate-400 mt-2">Sin movimientos todavía en esta tarjeta.</p>}
          {exp&&<button className="mt-2 flex items-center gap-1 text-xs text-blue-600 font-medium" onClick={()=>update(d=>{if(!d.consumosTiempoReal)d.consumosTiempoReal={tarjetas:DEFAULT_TARJETAS_RT()};if(!d.consumosTiempoReal.tarjetas[idx].manuales)d.consumosTiempoReal.tarjetas[idx].manuales=[];d.consumosTiempoReal.tarjetas[idx].manuales.push({id:uid(),fecha:hoyLocal(),desc:"",cuota:"",monto:0});return d})}>{I.plus({className:"w-3.5 h-3.5"})} Agregar consumo manual</button>}
        </div>})}</div>
        {autoUnmatched.length>0&&<div className="mt-3">
          <label className="text-xs font-medium text-amber-600 mb-1 block">Consumos automáticos sin tarjeta asignada (completá el "Últ. 4" que corresponda)</label>
          <div className="max-h-40 overflow-y-auto space-y-1 bg-amber-50 rounded-lg p-2">{autoUnmatched.map(m=><div key={m.id} className="flex items-center gap-2 text-xs py-0.5"><span className="text-slate-400 shrink-0 w-16">{new Date(m.fecha).toLocaleDateString("es-AR")}</span><span className="flex-1 truncate text-slate-600">{m.desc}</span><span className="font-medium text-slate-700 shrink-0">{fmtARS(m.monto)}</span></div>)}</div>
        </div>}
        <button className="mt-3 flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium" onClick={()=>update(d=>{if(!d.consumosTiempoReal)d.consumosTiempoReal={tarjetas:[]};d.consumosTiempoReal.tarjetas.push({id:uid(),nombre:"Nueva tarjeta",last4:"",limite:0,manuales:[]});return d})}>{I.plus({className:"w-4 h-4"})} Agregar tarjeta</button>
        <p className="text-xs text-slate-400 mt-2">El total de cada tarjeta suma lo identificado automático (por los últimos 4 dígitos) más lo cargado a mano. Usá la carga manual para lo que el automático no llega a ver.</p>
      </Card>;
    }

    case "allowanceEvelyn": return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.banknote} title="Mensualidad Evelyn" sub="Control de mensualidad y descuentos"/></div></div>
      <div className="mb-3"><label className="text-xs font-medium text-slate-500 mb-1 block">Total Mensualidad</label><NI value={alEve.total} className="max-w-xs" onChange={v=>update(d=>{if(!d.allowanceEvelyn)d.allowanceEvelyn={total:0,deductions:[]};d.allowanceEvelyn.total=v;return d})}/></div>
      <label className="text-xs font-medium text-slate-500 mb-2 block">Descuentos (cuotas, adelantos, etc.)</label>
      <div className="space-y-2">{(alEve.deductions||[]).map((ded,i)=><div key={ded.id} className="flex items-center gap-2"><TI value={ded.description} placeholder="Concepto" className="flex-1" onChange={v=>update(d=>{d.allowanceEvelyn.deductions[i].description=v;return d})}/><NI value={ded.amount} className="w-28 shrink-0" onChange={v=>update(d=>{d.allowanceEvelyn.deductions[i].amount=v;return d})}/><button className="p-1 hover:bg-red-50 rounded-lg" onClick={()=>update(d=>{d.allowanceEvelyn.deductions=d.allowanceEvelyn.deductions.filter((_,j)=>j!==i);return d})}>{I.trash({className:"w-4 h-4 text-red-400"})}</button></div>)}</div>
      <button className="mt-2 flex items-center gap-1 text-xs text-blue-600 font-medium" onClick={()=>update(d=>{if(!d.allowanceEvelyn)d.allowanceEvelyn={total:0,deductions:[]};d.allowanceEvelyn.deductions.push({id:uid(),description:"",amount:0});return d})}>{I.plus({className:"w-3.5 h-3.5"})} Agregar descuento</button>
      <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1 mt-3"><div className="flex justify-between"><span className="text-slate-500">Mensualidad</span><span className="font-medium">{fmtARS(alEve.total)}</span></div><div className="flex justify-between"><span className="text-slate-500">− Descuentos</span><span className="font-medium text-amber-600">−{fmtARS(alEveDed)}</span></div><div className="border-t border-slate-200 pt-1 flex justify-between"><span className="text-slate-700 font-semibold">= Neto a percibir</span><span className="font-bold text-emerald-600">{fmtARS(alEve.total-alEveDed)}</span></div></div></Card>;

    case "allowanceLautaro": return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.banknote} title="Mensualidad Lautaro" sub="Control de mensualidad y descuentos"/></div></div>
      <div className="mb-3"><label className="text-xs font-medium text-slate-500 mb-1 block">Total Mensualidad</label><NI value={alLau.total} className="max-w-xs" onChange={v=>update(d=>{if(!d.allowanceLautaro)d.allowanceLautaro={total:0,deductions:[]};d.allowanceLautaro.total=v;return d})}/></div>
      <label className="text-xs font-medium text-slate-500 mb-2 block">Descuentos (cuotas, adelantos, etc.)</label>
      <div className="space-y-2">{(alLau.deductions||[]).map((ded,i)=><div key={ded.id} className="flex items-center gap-2"><TI value={ded.description} placeholder="Concepto" className="flex-1" onChange={v=>update(d=>{d.allowanceLautaro.deductions[i].description=v;return d})}/><NI value={ded.amount} className="w-28 shrink-0" onChange={v=>update(d=>{d.allowanceLautaro.deductions[i].amount=v;return d})}/><button className="p-1 hover:bg-red-50 rounded-lg" onClick={()=>update(d=>{d.allowanceLautaro.deductions=d.allowanceLautaro.deductions.filter((_,j)=>j!==i);return d})}>{I.trash({className:"w-4 h-4 text-red-400"})}</button></div>)}</div>
      <button className="mt-2 flex items-center gap-1 text-xs text-blue-600 font-medium" onClick={()=>update(d=>{if(!d.allowanceLautaro)d.allowanceLautaro={total:0,deductions:[]};d.allowanceLautaro.deductions.push({id:uid(),description:"",amount:0});return d})}>{I.plus({className:"w-3.5 h-3.5"})} Agregar descuento</button>
      <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1 mt-3"><div className="flex justify-between"><span className="text-slate-500">Mensualidad</span><span className="font-medium">{fmtARS(alLau.total)}</span></div><div className="flex justify-between"><span className="text-slate-500">− Descuentos</span><span className="font-medium text-amber-600">−{fmtARS(alLauDed)}</span></div><div className="border-t border-slate-200 pt-1 flex justify-between"><span className="text-slate-700 font-semibold">= Neto a percibir</span><span className="font-bold text-emerald-600">{fmtARS(alLau.total-alLauDed)}</span></div></div></Card>;

    case "cleaning": return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.spray} title="Cuenta Limpieza" sub={`${MONTHS[month]} ${year}`}/></div></div>
      <div className="mb-4"><label className="text-xs font-medium text-slate-500 mb-1 block">Acuerdo vigente</label><TA value={cl.agreement||""} placeholder="Ej: 2 veces/semana, 4hs, $X/hora + transporte" onChange={v=>update(d=>{if(!d.cleaning)d.cleaning={agreement:"",weeks:[]};d.cleaning.agreement=v;return d})}/></div>
      <div className="space-y-2 mb-3"><div className="grid grid-cols-[24px_1fr_90px_90px_34px_28px] sm:grid-cols-[24px_1fr_110px_110px_34px_28px] gap-2 text-xs font-medium text-slate-500 px-1"><span/><span>Semana</span><span className="text-right">Pago</span><span className="text-right">Transporte</span><span className="text-center">Pag.</span><span/></div>
        {cl.weeks.map((w,i)=><div key={w.id} className="grid grid-cols-[24px_1fr_90px_90px_34px_28px] sm:grid-cols-[24px_1fr_110px_110px_34px_28px] gap-2 items-center"><PT value={w.persist} onChange={()=>update(d=>{d.cleaning.weeks[i].persist=!d.cleaning.weeks[i].persist;return d})}/><TI value={w.label} placeholder={`Semana ${i+1}`} onChange={v=>update(d=>{d.cleaning.weeks[i].label=v;return d})}/><NI value={w.pay} onChange={v=>update(d=>{d.cleaning.weeks[i].pay=v;return d})}/><NI value={w.transport} onChange={v=>update(d=>{d.cleaning.weeks[i].transport=v;return d})}/><button className={`p-1 rounded-md border transition justify-self-center ${w.paid?"bg-emerald-50 border-emerald-300 text-emerald-600":"bg-slate-50 border-slate-200 text-slate-300"}`} title={w.paid?"Pagada":"Pendiente"} onClick={()=>update(d=>{d.cleaning.weeks[i].paid=!d.cleaning.weeks[i].paid;return d})}>{w.paid?I.check({className:"w-3.5 h-3.5"}):<div className="w-3.5 h-3.5 rounded-full border-2 border-slate-300"/>}</button><button className="p-0.5 hover:bg-red-50 rounded" onClick={()=>update(d=>{d.cleaning.weeks=d.cleaning.weeks.filter((_,j)=>j!==i);return d})}>{I.trash({className:"w-3.5 h-3.5 text-red-400"})}</button></div>)}</div>
      <button className="mb-3 flex items-center gap-1 text-sm text-blue-600 font-medium" onClick={()=>update(d=>{if(!d.cleaning)d.cleaning={agreement:"",weeks:[]};d.cleaning.weeks.push({id:uid(),label:`Semana ${d.cleaning.weeks.length+1}`,pay:0,transport:0,persist:true});return d})}>{I.plus({className:"w-4 h-4"})} Agregar semana</button>
      <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1"><div className="flex justify-between"><span className="text-slate-500">Total Pago</span><span className="font-medium">{fmtARS(clPay)}</span></div><div className="flex justify-between"><span className="text-slate-500">Total Transporte</span><span className="font-medium">{fmtARS(clTrans)}</span></div><div className="border-t border-slate-200 pt-1 flex justify-between"><span className="text-slate-700 font-semibold">Total a Abonar</span><span className="font-bold text-blue-700">{fmtARS(clAll)}</span></div><div className="flex justify-between"><span className="text-slate-500">Semanas pagadas</span><span className="font-medium">{cl.weeks.filter(w=>w.paid).length}/{cl.weeks.length}</span></div></div>
      <button className="mt-3 flex items-center gap-1.5 text-sm text-blue-600 font-medium" onClick={()=>doShot("shot-limpieza",`limpieza-${pk}.png`)}>{I.camera({className:"w-4 h-4"})} Copiar detalle (imagen)</button>{shotMsg&&<span className="text-xs text-emerald-600 ml-2">{shotMsg}</span>}
      </Card>;

    case "viandas": {
      const{upd,ent,pagos,pu,selIds,selUnits,semanasTxt,pagoWeeks,concepto,registrarPago,anularPago,generarSemanas,agregarSemana,copiarConcepto}=V;
      const GRID="grid grid-cols-[24px_1fr_64px_96px_28px] sm:grid-cols-[24px_1fr_80px_120px_130px_28px] gap-2";
      return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.utensils} title="Cuenta Viandas" sub={`${MONTHS[month]} ${year} · semanas de lunes a viernes`}/></div></div>
      <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-3 mb-4">
        <div><label className="text-xs font-medium text-slate-500 mb-1 block">Precio por unidad</label><NI value={pu} onChange={v=>upd(x=>{x.precioUnit=v})}/></div>
        <div><label className="text-xs font-medium text-slate-500 mb-1 block">Acuerdo / notas</label><TA value={vi.nota||""} placeholder="Ej: 10 viandas por semana, se paga de a 2 semanas" onChange={v=>upd(x=>{x.nota=v})}/></div>
      </div>
      <div className="space-y-2 mb-3">
        <div className={`${GRID} text-xs font-medium text-slate-500 px-1`}><span/><span>Semana del (lunes)</span><span className="text-right">Unid.</span><span className="text-right hidden sm:block">Subtotal</span><span className="text-center">Estado</span><span/></div>
        {ent.map(w=>{const i=(vi.entregas||[]).findIndex(z=>z.id===w.id);return <div key={w.id} className={`${GRID} items-center`}>
          {w.paid?<span className="text-emerald-500 justify-self-center">{I.check({className:"w-4 h-4"})}</span>:<input type="checkbox" className="justify-self-center w-4 h-4" title="Incluir en el próximo pago" checked={!!viSel[w.id]} onChange={e=>setViSel(p2=>({...p2,[w.id]:e.target.checked}))}/>}
          <input type="date" value={w.desde||""} className="text-sm border border-slate-200 rounded-lg py-1.5 px-2 bg-slate-50 w-full" onChange={e=>upd(x=>{x.entregas[i].desde=e.target.value})}/>
          <NI value={w.unidades||0} prefix="" placeholder="0" onChange={v=>upd(x=>{x.entregas[i].unidades=v})}/>
          <span className="hidden sm:block text-right text-sm font-medium text-slate-700">{fmtARS(M.costoVianda(w))}</span>
          <span className={`text-xs text-center ${w.paid?"text-emerald-600":"text-amber-600"}`}>{w.paid?`Abonada ${ddmm(w.fecha)}`:"Pendiente"}</span>
          <button className="p-0.5 hover:bg-red-50 rounded" title="Borrar semana" onClick={()=>{if(w.paid){alert("Esta semana está en un pago: anulá el pago primero.");return}upd(x=>{x.entregas=x.entregas.filter(z=>z.id!==w.id)})}}>{I.trash({className:"w-3.5 h-3.5 text-red-400"})}</button>
        </div>})}
      </div>
      <div className="flex flex-wrap gap-4 mb-3">
        <button className="flex items-center gap-1 text-sm text-blue-600 font-medium" onClick={generarSemanas}>{I.plus({className:"w-4 h-4"})} Generar semanas del mes</button>
        <button className="flex items-center gap-1 text-sm text-blue-600 font-medium" onClick={agregarSemana}>{I.plus({className:"w-4 h-4"})} Agregar semana</button>
      </div>
      {selIds.length>0&&<div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-700">Pagar <b>{selIds.length}</b> semana(s) · {selUnits} unid. · <b>{fmtARS(selUnits*pu)}</b></span>
        <span className="flex-1"/>
        <label className="text-xs text-slate-500">Fecha de pago</label>
        <input type="date" value={viFechaPago} className="text-sm border border-slate-200 rounded-lg py-1 px-2 bg-white" onChange={e=>setViFechaPago(e.target.value)}/>
        <button className="text-sm text-white font-medium px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700" onClick={registrarPago}>Registrar pago</button>
      </div>}
      <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1 mb-4">
        <div className="flex justify-between"><span className="text-slate-500">Unidades del mes</span><span className="font-medium">{viUnits}</span></div>
        <div className="border-t border-slate-200 pt-1 flex justify-between"><span className="text-slate-700 font-semibold">Total del mes</span><span className="font-bold text-blue-700">{fmtARS(viTotal)}</span></div>
        <div className="flex justify-between"><span className="text-slate-500">Abonado</span><span className="font-medium text-emerald-600">{fmtARS(viPagado)}</span></div>
        <div className="flex justify-between"><span className="text-slate-500">Pendiente</span><span className="font-medium text-amber-600">{fmtARS(viTotal-viPagado)}</span></div>
      </div>
      <label className="text-xs font-medium text-slate-500 mb-2 block">Pagos del mes</label>
      {pagos.length===0&&<p className="text-xs text-slate-400 mb-2">Todavía no registraste pagos. Tildá las semanas y tocá "Registrar pago".</p>}
      <div className="space-y-2 mb-3">{pagos.map(pg=><div key={pg.id} className="border border-slate-200 rounded-lg p-2.5">
        <div className="flex items-center gap-2 text-sm"><span className="font-medium text-slate-700 shrink-0">{fmtFecha(pg.fecha)}</span><span className="text-slate-500 flex-1">Semanas del {semanasTxt(pagoWeeks(pg))}</span><span className="font-semibold text-slate-800 shrink-0">{fmtARS(pg.monto)}</span></div>
        <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs">
          <button className="flex items-center gap-1 text-blue-600 font-medium" onClick={()=>doShot(`shot-pago-${pg.id}`,`viandas-pago-${pg.fecha}.png`)}>{I.camera({className:"w-3.5 h-3.5"})} Copiar comprobante</button>
          <button className="text-blue-600 font-medium" onClick={()=>copiarConcepto(pg)}>Copiar concepto</button>
          <span className="text-slate-400">"{concepto(pg)}"</span>
          <span className="flex-1"/>
          <button className="text-red-400" onClick={()=>anularPago(pg.id)}>Anular</button>
        </div>
      </div>)}</div>
      <button className="flex items-center gap-1.5 text-sm text-blue-600 font-medium" onClick={()=>doShot("shot-viandas",`viandas-${pk}.png`)}>{I.camera({className:"w-4 h-4"})} Copiar detalle del mes (imagen)</button>{shotMsg&&<span className="text-xs text-emerald-600 ml-2">{shotMsg}</span>}
      </Card>;
    }

    case "savings": return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.vault} title="Ahorros" sub="Cuentas y montos acumulados"/></div></div>
      <div className="space-y-2">{(data.savings?.accounts||[]).map((acc,i)=><div key={acc.id} className="flex items-center gap-2 flex-wrap sm:flex-nowrap"><PT value={acc.persist} onChange={()=>update(d=>{d.savings.accounts[i].persist=!d.savings.accounts[i].persist;return d})}/><TI value={acc.name} placeholder="Cuenta (ej: Brubank, Dólares Colchón)" className="flex-1 min-w-[120px]" onChange={v=>update(d=>{d.savings.accounts[i].name=v;return d})}/><NI value={acc.amountARS} prefix="ARS" className="w-28 shrink-0" onChange={v=>update(d=>{d.savings.accounts[i].amountARS=v;return d})}/><NI value={acc.amountUSD} prefix="USD" className="w-28 shrink-0" onChange={v=>update(d=>{d.savings.accounts[i].amountUSD=v;return d})}/><button className="p-1 hover:bg-red-50 rounded-lg" onClick={()=>update(d=>{d.savings.accounts=d.savings.accounts.filter((_,j)=>j!==i);return d})}>{I.trash({className:"w-4 h-4 text-red-400"})}</button></div>)}</div>
      <button className="mt-3 flex items-center gap-1 text-sm text-blue-600 font-medium" onClick={()=>update(d=>{if(!d.savings)d.savings={accounts:[]};d.savings.accounts.push({id:uid(),name:"",amountARS:0,amountUSD:0,persist:true});return d})}>{I.plus({className:"w-4 h-4"})} Agregar cuenta</button>
      <div className="bg-slate-50 rounded-lg p-3 text-xs mt-3 flex justify-between flex-wrap gap-2"><div><span className="text-slate-500">Total ARS: </span><span className="font-bold">{fmtARS((data.savings?.accounts||[]).reduce((s,a)=>s+(a.amountARS||0),0))}</span></div><div><span className="text-slate-500">Total USD: </span><span className="font-bold">{fmtUSD((data.savings?.accounts||[]).reduce((s,a)=>s+(a.amountUSD||0),0))}</span></div></div></Card>;

    case "notes": return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.note} title="Anotaciones Mensuales" sub="CBUs, datos útiles, recordatorios"/></div></div>
      <div className="space-y-3">{(data.notes||[]).map((n,i)=><div key={n.id} className="border border-slate-100 rounded-lg p-3 bg-slate-50/50 space-y-2"><div className="flex items-center gap-1.5"><PT value={n.persist} onChange={()=>update(d=>{d.notes[i].persist=!d.notes[i].persist;return d})}/><TI value={n.title} placeholder="Título" className="flex-1 font-medium" onChange={v=>update(d=>{d.notes[i].title=v;return d})}/><button className="p-1 hover:bg-red-50 rounded-lg" onClick={()=>update(d=>{d.notes=d.notes.filter((_,j)=>j!==i);return d})}>{I.trash({className:"w-4 h-4 text-red-400"})}</button></div><TA value={n.content||""} placeholder="Contenido..." bg="bg-white" onChange={v=>update(d=>{d.notes[i].content=v;return d})}/></div>)}</div>
      <button className="mt-3 flex items-center gap-1 text-sm text-blue-600 font-medium" onClick={()=>update(d=>{if(!d.notes)d.notes=[];d.notes.push({id:uid(),title:"",content:"",persist:true});return d})}>{I.plus({className:"w-4 h-4"})} Agregar anotación</button></Card>;

    case "files": return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.file} title="Archivos del Mes" sub="Resúmenes de tarjeta — se convierten solos a texto"/></div></div>
      <input ref={fileInputRef} type="file" className="hidden" multiple onChange={e=>{Array.from(e.target.files||[]).forEach(uploadFile);e.target.value=""}}/>
      <button className={`mb-3 flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg transition ${uploading?"bg-slate-100 text-slate-400":"bg-blue-600 text-white hover:bg-blue-700"}`} disabled={uploading} onClick={()=>fileInputRef.current?.click()}>{I.upload({className:"w-4 h-4"})} {uploading?"Subiendo...":"Subir archivo"}</button>
      {periodFiles.length>0&&<div className="space-y-1">{periodFiles.filter(f=>f.name!==".emptyFolderPlaceholder"&&!f.name.startsWith("__bg__")).map(f=>{const cs=convStatus[f.name];return<div key={f.name}>
        <div className="flex items-center gap-2 text-sm py-1.5 px-2 rounded-lg hover:bg-slate-50">
          <a href={fileUrl(f.name)} target="_blank" rel="noopener" className="flex items-center gap-2 flex-1 text-blue-600 hover:underline min-w-0">{I.file({className:"w-4 h-4 shrink-0"})}<span className="truncate">{f.name}</span></a>
          <span className="text-xs text-slate-400 shrink-0">{f.metadata?.size?`${(f.metadata.size/1024).toFixed(0)}KB`:""}</span>
          {cs?.status==="processing"&&<Badge color="amber">Convirtiendo…</Badge>}
          {cs?.status==="done"&&<button onClick={()=>setOpenMd(openMd===f.name?null:f.name)}><Badge color="green">{openMd===f.name?"Ocultar texto":"Ver texto"}</Badge></button>}
          {cs?.status==="error"&&<Badge color="red" title={cs.error}>Error conversión</Badge>}
          <button className="p-1 hover:bg-red-50 rounded" onClick={()=>deleteFile(f.name)}>{I.trash({className:"w-3.5 h-3.5 text-red-400"})}</button>
        </div>
        {openMd===f.name&&cs?.markdown&&<pre className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 mt-1 mb-2 whitespace-pre-wrap max-h-96 overflow-y-auto">{cs.markdown}</pre>}
      </div>})}</div>}
      {periodFiles.filter(f=>f.name!==".emptyFolderPlaceholder"&&!f.name.startsWith("__bg__")).length===0&&<p className="text-xs text-slate-400">Sin archivos para este período.</p>}</Card>;

    case "cashBudget": return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.banknote} title="Efectivo no registrado" sub="Presupuesto de gastos en efectivo que no pasan por tarjeta"/></div></div>
      <div className="flex items-center gap-3 flex-wrap"><NI value={(data.cashBudget||{}).amountARS||0} className="max-w-xs" onChange={v=>update(d=>{if(!d.cashBudget)d.cashBudget={amountARS:0,note:""};d.cashBudget.amountARS=v;return d})}/><TI value={(data.cashBudget||{}).note||""} placeholder="Nota (opcional)" className="flex-1 min-w-[150px]" onChange={v=>update(d=>{if(!d.cashBudget)d.cashBudget={amountARS:0,note:""};d.cashBudget.note=v;return d})}/></div>
      <p className="text-xs text-slate-400 mt-2">Se suma a los Egresos Reales del mes.</p></Card>;

    case "serviciosPeajes": {
      const NOM={edesur:"Luz · Edesur",aysa:"Agua · AySA",metrogas:"Gas · Metrogas",arqui:"Tasa SUM · ARQUI"};
      const hoyS=new Date().toISOString().slice(0,10);
      const fd=s=>s?`${s.slice(8,10)}/${s.slice(5,7)}`:"—";
      const hace=ts=>{const h=Math.round((Date.now()-new Date(ts).getTime())/3600000);return h<24?`hace ${h} h`:`hace ${Math.round(h/24)} d`};
      const fila=s=>{
        const it=s.items||{};const venc=Number(s.total_propio)||0;let det="",estado="ok";
        if(s.servicio==="edesur"){det=`Saldo ${fmtARS(s.total)}`+(venc>0?` · vencido ${fmtARS(venc)}`:"");if(venc>0)estado="mal"}
        if(s.servicio==="aysa"){const enProc=(it.cupones||[]).filter(c=>/proceso/i.test(c.estado||"")).reduce((a,c)=>a+c.monto,0);det=`Vigente ${fmtARS(it.saldo_vigente||0)}`+(enProc?` · pago en proceso ${fmtARS(enProc)}`:"")+(venc>0?` · vencido ${fmtARS(venc)}`:"");if(venc>0)estado="mal";else if(enProc)estado="ojo"}
        if(s.servicio==="metrogas"){const fa=it.factura_actual||{};det=(venc>0?`Deuda ${fmtARS(venc)}`:"Sin deuda")+(fa.venc?` · últ. factura ${fmtARS(fa.monto||0)} (vto ${fd(fa.venc)})`:"")+(it.debito_automatico?"":" · sin débito automático");if(venc>0)estado="mal";else if(!it.debito_automatico)estado="ojo"}
        if(s.servicio==="arqui"){const cs=Array.isArray(it)?it:[];const prop=cs.filter(c=>!c.excluida);const excl=cs.filter(c=>c.excluida);det=(prop.length?prop.map(c=>`${c.periodo.slice(0,7)}: ${fmtARS(c.saldo)}`).join(" · "):"Sin deuda propia")+(excl.length?` · ${excl.length} cuota(s) que no son nuestras`:"");if(prop.some(c=>c.vencimiento&&c.vencimiento<hoyS))estado="mal"}
        const col=estado==="mal"?"bg-red-50 border-red-200":estado==="ojo"?"bg-amber-50 border-amber-200":"bg-emerald-50 border-emerald-200";
        const dot=estado==="mal"?"🔴":estado==="ojo"?"🟡":"🟢";
        return <div key={s.servicio+s.cuenta} className={`rounded-lg border px-3 py-2 ${col}`}><div className="flex items-center justify-between gap-2"><span className="text-sm font-medium text-slate-800">{dot} {NOM[s.servicio]||s.servicio}</span><span className="text-xs text-slate-400">{hace(s.consultado_at)}</span></div><p className="text-xs text-slate-600 mt-0.5">{det}</p></div>;
      };
      const totPeajes=svc.peajesMes.reduce((a,r)=>a+Number(r.total||0),0);
      const trabajo=svc.peajesMes.reduce((a,r)=>a+Number(r.trabajo||0),0);
      const AUTOS={HPA724:"Meriva",BZI513:"Clio",TUV836:"Renault 18"};
      const porServ={};svc.consumos.forEach(c=>{(porServ[c.servicio]=porServ[c.servicio]||[]).push(c)});
      return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.zap} title="Servicios y peajes" sub="Se actualiza solo lunes y jueves (TelePASE, Edesur, AySA, Metrogas, ARQUI). Solo lectura: los montos ya están dentro de las tarjetas o de Egresos"/></div><button className="p-1.5 hover:bg-slate-100 rounded-lg" title="Recargar" onClick={loadSvc}>{I.refresh({className:"w-4 h-4 text-slate-500"})}</button></div>
        {!svc.cargado?<p className="text-sm text-slate-400">Cargando…</p>:svc.error?<p className="text-sm text-red-500">No pude leer los datos: {svc.error}</p>:<div className="space-y-4">
          <div><p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Estado de cuenta (última consulta)</p><div className="grid sm:grid-cols-2 gap-2">{svc.estado.map(fila)}</div></div>
          {svc.facturas.length>0&&<div><p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Facturas con vencimiento en {pk}</p><div className="space-y-1">{svc.facturas.sort((a,b)=>(a.venc1||"").localeCompare(b.venc1||"")).map(f=><div key={f.servicio+f.numero} className="flex justify-between text-sm"><span className="text-slate-700">{NOM[f.servicio]||f.servicio} <span className="text-xs text-slate-400">vto {fd(f.venc1)}</span></span><span className="font-medium">{fmtARS(f.monto)}</span></div>)}</div></div>}
          <div><p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Peajes de {pk}</p>
            {svc.peajesMes.length===0?<p className="text-sm text-slate-400">Sin pasadas registradas este mes (TelePASE publica las pasadas con unos días de demora).</p>:<div className="space-y-1">
              {svc.peajesMes.map(r=><div key={r.patente} className="flex justify-between text-sm"><span className="text-slate-700">{AUTOS[r.patente]||r.patente} <span className="text-xs text-slate-400">{r.pasadas} pasadas · bonificado {fmtARS(r.bonificado)}</span></span><span className="font-medium">{fmtARS(r.total)}</span></div>)}
              <div className="flex justify-between text-sm border-t border-slate-100 pt-1"><span className="text-slate-500">Total · de eso, ida/vuelta al trabajo</span><span className="font-semibold">{fmtARS(totPeajes)} · {fmtARS(trabajo)}</span></div></div>}
            {svc.sinBonif.length>0&&<p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-2 py-1 mt-2">⚠️ {svc.sinBonif.length} vuelta(s) sin tramo corto ({svc.sinBonif.map(r=>fd(r.fecha)).join(", ")}): ~{fmtARS(svc.sinBonif.reduce((a,r)=>a+r.tarifa/2,0))} a reclamar a AUBASA.</p>}
            {svc.impagas.map(p=><p key={p.comprobante} className="text-xs text-red-700 bg-red-50 rounded-lg px-2 py-1 mt-2">🔴 Factura {p.concesionario} {p.comprobante} impaga: {fmtARS(p.monto2)} (vto {fd(p.venc1)}{p.venc2?` / ${fd(p.venc2)}`:""}).</p>)}
          </div>
          {Object.keys(porServ).length>0&&<div><p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Consumo últimos meses</p><div className="space-y-1">{Object.entries(porServ).map(([s,arr])=><div key={s} className="text-xs text-slate-600"><span className="font-medium text-slate-700">{NOM[s]||s}:</span> {arr.slice(-6).map(c=>`${fd(c.fecha)} ${Math.round(c.consumo)} ${c.unidad}`).join(" · ")}</div>)}</div></div>}
        </div>}
      </Card>;
    }
    case "reimbursements": {const rs=data.reimbursements||[];const pend=rs.filter(r=>r.status!=="received").reduce((s,r)=>s+(r.amount||0),0);const rec=rs.filter(r=>r.status==="received").reduce((s,r)=>s+(r.amount||0),0);return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.refresh} title="Reintegros" sub="Vet, Telépase, devoluciones — plata a recuperar"/></div></div>
      <div className="flex gap-2 mb-3 flex-wrap"><Badge color="amber">Pendiente: {fmtARS(pend)}</Badge><Badge color="green">Cobrado: {fmtARS(rec)}</Badge></div>
      <div className="space-y-2">{rs.map((r,i)=><div key={r.id} className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
        <PT value={r.persist} onChange={()=>update(d=>{d.reimbursements[i].persist=!d.reimbursements[i].persist;return d})}/>
        <button className={`p-1.5 rounded-lg border transition shrink-0 ${r.status==="received"?"text-emerald-500 border-emerald-300 bg-emerald-50":"text-slate-300 border-slate-200"}`} title={r.status==="received"?"Cobrado":"Pendiente de cobro"} onClick={()=>update(d=>{const x=d.reimbursements[i];x.status=x.status==="received"?"pending":"received";x.receivedAt=x.status==="received"?new Date().toISOString():null;return d})}>{r.status==="received"?I.check({className:"w-4 h-4"}):<div className="w-4 h-4 rounded-full border-2 border-slate-300"/>}</button>
        <TI value={r.concept} placeholder="Concepto (Vet, Telépase…)" className="flex-1 min-w-[120px]" onChange={v=>update(d=>{d.reimbursements[i].concept=v;return d})}/>
        <select value={r.cardRef||""} title="Tarjeta donde se cargó" className="text-xs border border-slate-200 rounded-lg py-2 px-1 bg-slate-50 shrink-0" style={{width:"6rem"}} onChange={e=>update(d=>{d.reimbursements[i].cardRef=e.target.value;return d})}><option value="">Tarjeta…</option>{data.cards.map(c=><option key={c.id} value={c.name}>{c.name}</option>)}</select>
        <NI value={r.amount} className="w-28 shrink-0" onChange={v=>update(d=>{d.reimbursements[i].amount=v;return d})}/>
        <button className="p-1 hover:bg-red-50 rounded-lg" onClick={()=>update(d=>{d.reimbursements=d.reimbursements.filter((_,j)=>j!==i);return d})}>{I.trash({className:"w-4 h-4 text-red-400"})}</button>
      </div>)}</div>
      <button className="mt-3 flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium" onClick={()=>update(d=>{if(!d.reimbursements)d.reimbursements=[];d.reimbursements.push({id:uid(),concept:"",amount:0,status:"pending",cardRef:"",persist:false});return d})}>{I.plus({className:"w-4 h-4"})} Agregar reintegro</button></Card>;}

    case "bankBalances": {const bb=data.bankBalances||[];const tARS=bb.reduce((s,b)=>s+(b.amountARS||0),0);const tUSD=bb.reduce((s,b)=>s+(b.amountUSD||0),0);return <Card key={key}><div className="flex items-center gap-2"><Grip section/><div className=" flex-1"><ST icon={I.vault} title="Conciliación bancaria" sub="Saldo de cada cuenta en el momento — tomá el mismo día en todas"/></div></div>
      <div className="space-y-2">{bb.map((b,i)=><div key={b.id} className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
        <PT value={b.persist} onChange={()=>update(d=>{d.bankBalances[i].persist=!d.bankBalances[i].persist;return d})}/>
        <TI value={b.name} placeholder="Cuenta (Galicia, BBVA…)" className="flex-1 min-w-[120px]" onChange={v=>update(d=>{d.bankBalances[i].name=v;return d})}/>
        <NI value={b.amountARS} prefix="ARS" className="w-28 shrink-0" onChange={v=>update(d=>{d.bankBalances[i].amountARS=v;return d})}/>
        <NI value={b.amountUSD} prefix="USD" className="w-28 shrink-0" onChange={v=>update(d=>{d.bankBalances[i].amountUSD=v;return d})}/>
        <input type="date" value={b.asOf||""} className="text-xs border border-slate-200 rounded-lg py-2 px-1 bg-slate-50 shrink-0 outline-none" onChange={e=>update(d=>{d.bankBalances[i].asOf=e.target.value;return d})}/>
        <button className="p-1 hover:bg-red-50 rounded-lg" onClick={()=>update(d=>{d.bankBalances=d.bankBalances.filter((_,j)=>j!==i);return d})}>{I.trash({className:"w-4 h-4 text-red-400"})}</button>
      </div>)}</div>
      <button className="mt-3 flex items-center gap-1 text-sm text-blue-600 font-medium" onClick={()=>update(d=>{if(!d.bankBalances)d.bankBalances=[];d.bankBalances.push({id:uid(),name:"",amountARS:0,amountUSD:0,asOf:hoyLocal(),persist:true});return d})}>{I.plus({className:"w-4 h-4"})} Agregar cuenta</button>
      <div className="bg-slate-50 rounded-lg p-3 text-xs mt-3 flex justify-between flex-wrap gap-2"><div><span className="text-slate-500">Total ARS: </span><span className="font-bold">{fmtARS(tARS)}</span></div><div><span className="text-slate-500">Total USD: </span><span className="font-bold">{fmtUSD(tUSD)}</span></div></div></Card>;}

    default: return null;
    }
  };

  const respaldo=<Card><ST icon={I.refresh} title="Backup y Seguridad" sub="Exportá e importá tu historial"/>
        <div className="flex flex-wrap gap-3">
          <button className="flex items-center gap-2 text-sm font-medium px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition" onClick={exportB}>{I.download({className:"w-4 h-4"})} Exportar JSON</button>
          <button className="flex items-center gap-2 text-sm font-medium px-4 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition" onClick={()=>setSI(!showImport)}>{I.upload({className:"w-4 h-4"})} Importar</button>
          <button className="flex items-center gap-2 text-sm font-medium px-4 py-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition" onClick={resetPeriod}>{I.xCircle({className:"w-4 h-4"})} Resetear {pk}</button>
        </div>
        {showImport&&<div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-lg"><p className="text-xs text-amber-700 mb-2">Reemplazará TODOS los datos actuales.</p><input type="file" accept=".json" onChange={importB} className="text-sm"/></div>}
        <div className="mt-4 pt-3 border-t border-slate-100">
          <label className="text-xs font-medium text-slate-500 mb-1 block">Cuenta de Google para "Agendar vencimiento"</label>
          <input type="text" value={gcalUser} placeholder="0" onChange={e=>{const v=e.target.value;setGcalUser(v);try{localStorage.setItem("gcal_authuser",v)}catch(err){}}} className="w-full max-w-xs rounded-lg border border-slate-200 bg-slate-50 py-2 px-3 text-sm outline-none focus:border-blue-400"/>
          <p className="text-xs text-slate-400 mt-1">Recomendado: el <b>número</b> de usuario (0 = la primera cuenta con la que iniciaste sesión, 1 = la segunda, etc.) — es el "u/N" que ves en la URL de Google cuando estás logueado. También podés poner tu email (va como authuser), pero el número es lo más confiable.</p>
        </div>
        <div className="mt-3">
          <label className="text-xs font-medium text-slate-500 mb-1 block">Calendario destino (ID)</label>
          <input type="text" value={gcalSrc} placeholder="Ej: xxxxx@group.calendar.google.com" onChange={e=>{const v=e.target.value;setGcalSrc(v);try{localStorage.setItem("gcal_src",v)}catch(err){}}} className="w-full max-w-md rounded-lg border border-slate-200 bg-slate-50 py-2 px-3 text-sm outline-none focus:border-blue-400"/>
          <p className="text-xs text-slate-400 mt-1">Para que el evento caiga en tu calendario "1 - pareja", no va el nombre sino el <b>ID</b>. Buscalo en Google Calendar → Configuración → clic en "1 - pareja" → "Integrar calendario" → "ID de calendario" (termina en @group.calendar.google.com). Si lo dejás vacío, usa tu calendario principal.</p>
        </div>
      </Card>;

  if(esMovil){
    const nombreL4=l4=>{const t=M.tarjetas.find(x=>x.l4===l4);return t?t.nombre:l4?`Terminada en ${l4}`:""};
    const c={data,update,M,movs,svc,pk,month,year,setMonth,setYear,allData,isNew,syncStatus,cardSum,totalInc,incEve,incLau,dr,toUSD,alEve,alLau,alEveDed,alLauDed,renderSection,respaldo,runSyncNow,syncing,uploadCardFile,deleteCardFile,fileUrl,uploading,gcalUser,gcalSrc,doShot,shotMsg,asignarMov,categorizar,avisar,aviso,nombreL4,COLS,V,vi,viUnits,archivos:periodFiles.filter(f=>f.name!==".emptyFolderPlaceholder"&&!f.name.startsWith("__bg__")).length};
    return <><Movil c={c}/>{shotLimpieza}{shotViandas}</>;
  }
  return <div className="min-h-screen" style={bgUrl?{backgroundImage:`url("${bgUrl}")`,backgroundSize:"cover",backgroundPosition:"center",backgroundAttachment:"fixed"}:undefined}>
    {shotLimpieza}{shotViandas}
    <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-slate-200 shadow-sm">
      <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2.5"><div className="p-2 bg-blue-600 rounded-xl">{I.piggyBank({className:"w-5 h-5 text-white"})}</div><div><h1 className="text-lg font-semibold text-slate-800 leading-tight" style={{letterSpacing:"-.02em"}}>Finanzas E&amp;L</h1><p className="text-xs text-slate-400 leading-tight">Gestión mensual</p></div></div>
        <div className="flex items-center gap-2 flex-wrap">
          <select value={month} onChange={e=>setMonth(Number(e.target.value))} className="text-sm border border-slate-200 rounded-lg py-1.5 px-2 bg-white outline-none">{MONTHS.map((m,i)=><option key={i} value={i}>{m}</option>)}</select>
          <select value={year} onChange={e=>setYear(Number(e.target.value))} className="text-sm border border-slate-200 rounded-lg py-1.5 px-2 bg-white outline-none">{[2024,2025,2026,2027,2028].map(y=><option key={y} value={y}>{y}</option>)}</select>
          <input ref={bgInputRef} type="file" accept="image/*" className="hidden" onChange={e=>{const f=e.target.files&&e.target.files[0];if(f)uploadBg(f);e.target.value="";}}/>
          <button title="Fondo del mes" disabled={bgUploading} onClick={()=>bgInputRef.current&&bgInputRef.current.click()} className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-700 transition">{I.image({className:"w-4 h-4"})}</button>
          {data.bgPath&&<button title="Quitar fondo" onClick={removeBg} className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-red-500 transition">{I.x({className:"w-4 h-4"})}</button>}
          <SyncBadge status={syncStatus}/>
          <div style={{opacity:saveFlash?1:0,transition:"opacity .3s"}} className="flex items-center gap-1 text-xs">{I.check({className:"w-3.5 h-3.5 text-emerald-500"})}<span className="text-emerald-600 font-medium">OK</span></div>
          <button title="Cerrar sesión" onClick={()=>supabase.auth.signOut()} className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-red-500 transition">{I.logout({className:"w-4 h-4"})}</button>
        </div>
      </div>
    </header>

    <main className="max-w-4xl mx-auto px-4 py-5 space-y-5 relative z-10">
      {!isNew&&<div className="hidden xl:block fixed z-20" style={{right:"8px",top:"96px",width:"180px"}}>
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-3" style={{maxHeight:"80vh",overflowY:"auto"}}>
          <p className="text-xs font-semibold text-slate-500 mb-2 px-1">Índice</p>
          <nav className="space-y-0.5">{secOrder.map(k=><button key={k} onClick={()=>{const el=document.getElementById("sec-"+k);if(el)el.scrollIntoView({behavior:"smooth",block:"start"})}} className="w-full text-left text-xs text-slate-600 hover:bg-blue-50 hover:text-blue-700 rounded-md px-2 py-1.5 transition truncate">{SECTION_LABELS[k]||k}</button>)}</nav>
        </div>
      </div>}
      {isNew&&<Card className="text-center py-8">
        <div className="flex justify-center mb-3">{I.piggyBank({className:"w-8 h-8 text-blue-500"})}</div>
        <h3 className="text-base font-semibold text-slate-800 mb-1">El mes {MONTHS[month]} {year} todavía no existe</h3>
        <p className="text-xs text-slate-500 mb-4">{Object.keys(allData).length>0?"Al crearlo se copian los campos fijos del mes anterior con los montos en $0.":"Se creará un mes en blanco."}</p>
        <button className="inline-flex items-center gap-2 text-sm font-medium px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition" onClick={()=>update(d=>d)}>{I.plus({className:"w-4 h-4"})} Crear mes {MONTHS[month]} {year}</button>
      </Card>}

      {!isNew&&<>
      <h2 className="titulo-mes">{MONTHS[month]} {year}</h2>
      {/* Dashboard */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {[
          {l:"Ingresos",v:fmtARS(totalInc),s:fmtUSD(toUSD(totalInc)),Ic:I.trendUp,ci:"text-emerald-500",cv:"text-emerald-700"},
          {l:"Egresos Reales",v:fmtARS(totalEgr),s:`Fijos ${fmtARS(totalExpC)} · Tarjetas ${fmtARS(totalCards)}${M.usaResumen?"":" (consumos hasta hoy)"} · Reintegros −${fmtARS(M.totReintegros)} · Limp. ${fmtARS(clAll)} · Viandas ${fmtARS(viTotal)} · Transf. ${fmtARS(M.totCuentas)} · Efec. ${fmtARS(M.efectivo)}`,Ic:I.trendDown,ci:"text-red-500",cv:"text-red-700"},
          {l:"Saldo Neto",v:fmtARS(saldo),s:fmtUSD(toUSD(saldo)),Ic:I.wallet,ci:saldo>=0?"text-blue-500":"text-red-500",cv:saldo>=0?"text-blue-700":"text-red-700"},
        ].map(({l,v,s,Ic,ci,cv})=>{const g=l==="Saldo Neto";return <Card key={l} className="!p-4 origin-card" style={g?{background:"#e6efe8",borderColor:"#cfe3d8"}:undefined}><div className="flex items-start justify-between mb-1"><span className="text-xs" style={{color:g?"#4f7a6c":"var(--sub)"}}>{l}</span>{g?Ic({className:"w-4 h-4",style:{color:"#17493a"}}):Ic({className:`w-4 h-4 ${ci}`})}</div><p className={`font-semibold leading-tight ${g?"":cv}`} style={{fontSize:"22px",letterSpacing:"-.02em",color:g?(saldo>=0?"#0f3527":"#a3311f"):undefined}}>{v}</p><p className="text-xs mt-1" style={{color:g?"#5f8a7b":"var(--sub)"}}>{s}</p></Card>;})}
      </div>

      {/* Sortable sections */}
      <div ref={sectionsRef} className="space-y-5">
        {secOrder.map(k=><div key={k} id={`sec-${k}`} style={{scrollMarginTop:"80px"}}>{renderSection(k)}</div>)}
      </div>

      {/* Resumen Final */}
      <Card className="text-white origin-card" style={{background:"linear-gradient(160deg,#1c5644,#0f3527)",borderColor:"#0f3527"}}>
        <ST icon={I.users} title="Resumen del Mes" sub={`${MONTHS[month]} ${year}`}/>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-3">
          <div><p className="text-xs text-slate-400">Ingresos Totales</p><p className="text-lg font-bold text-emerald-400">{fmtARS(totalInc)}</p><p className="text-xs text-slate-500">{fmtUSD(toUSD(totalInc))}</p></div>
          <div><p className="text-xs text-slate-400">Egresos Reales</p><p className="text-lg font-bold text-red-400">{fmtARS(totalEgr)}</p><p className="text-xs text-slate-500 mt-0.5">{`Fijos ${fmtARS(totalExpC)} · Tarjetas ${fmtARS(totalCards)}${M.usaResumen?"":" (consumos hasta hoy)"} · Reintegros −${fmtARS(M.totReintegros)} · Limp. ${fmtARS(clAll)} · Viandas ${fmtARS(viTotal)} · Transf. ${fmtARS(M.totCuentas)} · Efec. ${fmtARS(M.efectivo)}`}</p></div>
          <div><p className="text-xs text-slate-400">Saldo Neto</p><p className={`text-lg font-bold ${saldo>=0?"text-blue-400":"text-red-400"}`}>{fmtARS(saldo)}</p><p className="text-xs text-slate-500">{fmtUSD(toUSD(saldo))}</p></div>
        </div>
      </Card>
      </>}

      {/* Leyenda */}
      <Card><div className="flex flex-wrap gap-3 text-xs text-slate-500">
        <div className="flex items-center gap-1">{I.pin({className:"w-3 h-3 text-blue-500"})}<span>Fijo (se copia)</span></div>
        <div className="flex items-center gap-1">{I.pinOff({className:"w-3 h-3 text-slate-300"})}<span>Temporal</span></div>
        <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full border-2 border-slate-300"/><span>Pendiente</span></div>
        <div className="flex items-center gap-1">{I.check({className:"w-3 h-3 text-emerald-500"})}<span>Pagado</span></div>
        <div className="flex items-center gap-1">{I.zap({className:"w-3 h-3 text-blue-500"})}<span>Déb. auto</span></div>
        <div className="flex items-center gap-1">{I.grip({className:"w-3 h-3 text-slate-400"})}<span>Arrastrar</span></div>
      </div></Card>

      {respaldo}
      <p className="text-center text-xs text-slate-400 pb-6">Finanzas E&L · Sync: {syncStatus} · {Object.keys(allData).length} período(s)</p>
    </main>
  </div>;
}

createRoot(document.getElementById("root")).render(<Root/>);
