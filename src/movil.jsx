import React,{useState,useEffect,useMemo,useRef,useCallback}from"react";
import{I,uid,fmtARS,NI,TI,TA,SyncBadge,MONTHS,hoyLocal,ddmm,fmtFecha,gcalDueUrl,supabase}from"./base.jsx";
import{CATEGORIAS,TOPE_BBVA,aMovimiento,nombreLindo}from"./calculo.js";

/* ---------- Utilidades ---------- */
const ent=n=>new Intl.NumberFormat("es-AR",{maximumFractionDigits:0}).format(Math.round(n||0));
const pesos=n=>`${(n||0)<0?"−":""}$ ${ent(Math.abs(n||0))}`;
const fmtUSD=n=>`US$ ${new Intl.NumberFormat("es-AR",{minimumFractionDigits:(n||0)%1?2:0,maximumFractionDigits:2}).format(n||0)}`;
const norm=t=>String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const DIAS=["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];
const diaLargo=(f,hoy)=>{const d=new Date(f+"T12:00:00");const h=new Date(hoy+"T12:00:00");const n=Math.round((h-d)/864e5);if(n===0)return"Hoy";if(n===1)return"Ayer";return`${DIAS[d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()].toLowerCase()}`};
const G=(d)=>(p)=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>{d}</svg>;
const J={
  inicio:G(<><path d="M7.5 3h9M8.5 3v2.6C6.4 6.7 5 8.8 5 11.2V18a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-6.8c0-2.4-1.4-4.5-3.5-5.6V3"/><path d="M5 13.5c2.3-1.4 4.7 1.4 7 0s4.7-1.4 7 0"/></>),
  movs:G(<><path d="M4 6h11M4 12h16M4 18h8"/></>),
  pagos:G(<><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/></>),
  cuentas:G(<><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12.5h.01M3 10h18"/></>),
  mas:G(<><circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/></>),
  buscar:G(<><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></>),
  atras:G(<path d="M15 5l-7 7 7 7"/>),
  sig:G(<path d="M9 5l7 7-7 7"/>),
  baja:G(<path d="M6 9l6 6 6-6"/>),
};

/* ---------- Rutas (#/pagos/tarjetas): el botón Atrás del celular vuelve a la pantalla anterior ---------- */
const leerRuta=()=>{const[a,b]=(window.location.hash||"").replace(/^#\/?/,"").split("/");return{tab:a||"inicio",sub:b||null}};
const ir=(tab,sub)=>{const h=`#/${tab}${sub?"/"+sub:""}`;if(window.location.hash!==h)window.location.hash=h};
const useRuta=()=>{const[r,setR]=useState(leerRuta);useEffect(()=>{const f=()=>{setR(leerRuta());window.scrollTo(0,0)};window.addEventListener("hashchange",f);return()=>window.removeEventListener("hashchange",f)},[]);return r};

/* ---------- Piezas ---------- */
const Grupo=({titulo,accion,children,className=""})=><section className={`m-grupo ${className}`}>{titulo&&<div className="m-grupo-tit"><h2>{titulo}</h2>{accion}</div>}<div className="m-lista">{children}</div></section>;
const Fila=({titulo,sub,monto,tono,onClick,izq,flecha=true})=>{const T=onClick?"button":"div";return<T className="m-fila" onClick={onClick}>{izq}<span className="m-fila-txt"><span className="m-fila-tit">{titulo}</span>{sub&&<span className={`m-fila-sub ${tono||""}`}>{sub}</span>}</span>{monto!=null&&<span className="m-monto">{monto}</span>}{onClick&&flecha&&J.sig({className:"m-flecha"})}</T>};
const Punto=({c})=><span className={`m-punto ${c}`}/>;
const Campo=({label,children,ayuda})=><label className="m-campo"><span>{label}</span>{children}{ayuda&&<small>{ayuda}</small>}</label>;
const Interruptor=({label,ayuda,value,onChange})=><button type="button" role="switch" aria-checked={!!value} className="m-switch" onClick={()=>onChange(!value)}><span><b>{label}</b>{ayuda&&<small>{ayuda}</small>}</span><i className={value?"on":""}/></button>;
const Segmento=({opciones,value,onChange})=><div className="m-seg" role="radiogroup">{opciones.map(([v,l])=><button type="button" role="radio" aria-checked={value===v} key={String(v)} className={value===v?"on":""} onClick={()=>onChange(v)}>{l}</button>)}</div>;
const Agregar=({children,onClick})=><button className="m-agregar" onClick={onClick}>{I.plus({width:18,height:18})}{children}</button>;
const Borrar=({onClick,que})=><button type="button" className="m-borrar" onClick={()=>{if(confirm(`¿Eliminar ${que}?`))onClick()}}>{I.trash({width:16,height:16})}Eliminar</button>;
// Renglón que se abre para editar. Solo uno abierto a la vez por lista.
const Editable=({id,abierto,setAbierto,titulo,sub,tono,monto,izq,children})=>{const on=abierto===id;return<div className={`m-edit ${on?"on":""}`}><button className="m-fila" aria-expanded={on} onClick={()=>setAbierto(on?null:id)}>{izq}<span className="m-fila-txt"><span className="m-fila-tit">{titulo}</span>{sub&&<span className={`m-fila-sub ${tono||""}`}>{sub}</span>}</span>{monto!=null&&<span className="m-monto">{monto}</span>}{J.baja({className:"m-flecha gira"})}</button>{on&&<div className="m-form">{children}</div>}</div>};
const Total=({filas})=><div className="m-total">{filas.map(([l,v,f])=><div key={l} className={f?"fuerte":""}><span>{l}</span><span>{v}</span></div>)}</div>;
const Vacio=({children})=><p className="m-vacio">{children}</p>;

/* Frasco: el nivel es lo que queda del ingreso del mes. */
const Frasco=({pct,chico})=>{
  const p=Math.max(0,Math.min(1,pct||0));const alto=92,base=122,y=base-alto*p;const id=useMemo(()=>"f"+uid().slice(0,8),[]);
  return<svg className={chico?"m-frasco chico":"m-frasco"} viewBox="0 0 100 130" aria-hidden="true">
    <defs><clipPath id={id}><path d="M27 21h46c0 7 17 10 17 27v60c0 9-7 16-16 16H26c-9 0-16-7-16-16V48c0-17 17-20 17-27z"/></clipPath></defs>
    <g clipPath={`url(#${id})`}><rect width="100" height="130" className="vidrio"/><g className="liquido" style={{transform:`translateY(${y}px)`}}><path d="M-10 4c15-7 30-7 45 0s30 7 45 0 30-7 45 0v140H-10z"/></g></g>
    <path className="borde" d="M27 21h46c0 7 17 10 17 27v60c0 9-7 16-16 16H26c-9 0-16-7-16-16V48c0-17 17-20 17-27z"/><rect className="tapa" x="22" y="6" width="56" height="14" rx="5"/>
  </svg>};

const metaMov=m=>[m.hora,m.medio==="cuenta"?`${m.cuenta} ${m.titular}`:m.titular].filter(Boolean).join(", ");
const FilaMov=({m,abrir})=><button className="m-fila mov" onClick={()=>abrir(m)}><span className="m-fila-txt"><span className="m-fila-tit">{m.nombre}</span><span className="m-fila-sub">{metaMov(m)}{m.asignacion==="pendiente"?<em>Sin asignar</em>:m.asignacion==="coraz"?<i>CORAZ</i>:m.asignacion==="excluido"?<i>No cuenta</i>:m.medio==="reintegro"?null:m.categoria?<i>{CATEGORIAS[m.categoria]||m.categoria}</i>:<em>Sin categoría</em>}</span></span><span className={`m-monto ${m.monto<0||m.ingreso?"entra":""}`}>{m.monto<0?`+${pesos(-m.monto)}`:pesos(m.monto)}{m.usd!=null&&<small>US$ {m.usd.toLocaleString("es-AR",{minimumFractionDigits:2})}</small>}</span></button>;

/* ---------- Inicio ---------- */
function Inicio({c,filtrar}){
  const{M,data,svc,totalInc}=c;const q=M.queda;
  const cola=useMemo(()=>porPagar(c),[c.data,c.svc,M]);
  const max=Math.max(1,...M.categorias.map(x=>x.monto));const[todas,setTodas]=useState(false);
  const cats=M.categorias.filter(x=>x.monto>0);const ver=todas?cats:cats.slice(0,6);
  const tit=M.titulares.filter(t=>t.monto>0);const sumT=tit.reduce((s,t)=>s+t.monto,0)||1;
  const ESP={__fijos:["pagos","egresos"],__viandas:["pagos","viandas"],__limpieza:["pagos","limpieza"],__cuotas:["pagos","consumos"],__manual:["pagos","consumos"],__efectivo:["pagos","efectivo"]};
  return<>
    <section className="m-hero">
      <Frasco pct={totalInc>0?q/totalInc:0}/>
      <div><p className="l">{q>=0?"A favor"+(M.esActual?" por ahora":""):"En contra"+(M.esActual?" por ahora":"")}</p><p className="n">{pesos(Math.abs(q))}</p><p className="s">Entraron {pesos(totalInc)}</p></div>
      <dl><div><dt>Gastado</dt><dd>{pesos(M.gastado)}</dd></div>{M.proyeccion!=null&&<div><dt>Al cierre serían</dt><dd>{pesos(M.proyeccion)}</dd></div>}{M.esActual&&<div><dt>En las cuentas</dt><dd>{pesos((data.bankBalances||[]).reduce((s,b)=>s+(b.amountARS||0),0))}</dd></div>}</dl>
    </section>
    {cola.length>0&&<Grupo titulo="Por pagar">{cola.map(x=><Fila key={x.k} izq={<Punto c={x.tono}/>} titulo={x.t} sub={x.s} tono={x.tono==="rojo"?"rojo":""} monto={x.m?pesos(x.m):null} onClick={()=>ir(...x.a)}/>)}</Grupo>}
    {M.bbva>0&&<Grupo titulo="Reintegros del BBVA"><button className="m-tope" onClick={()=>filtrar({medio:"reintegro"})}><span className="barra"><i style={{width:`${Math.min(100,M.bbva/TOPE_BBVA*100)}%`}}/></span><span><b>{pesos(M.bbva)}</b> de {pesos(TOPE_BBVA)}</span><span>{M.bbva<TOPE_BBVA?`Pueden gastar ${pesos((TOPE_BBVA-M.bbva)/0.2)} más con reintegro`:"Llegaron al tope"}</span></button></Grupo>}
    <Grupo titulo="En qué se fue">{ver.map(x=><button key={x.k} className="m-cat" onClick={()=>ESP[x.k]?ir(...ESP[x.k]):filtrar({cat:x.k==="__sin"?"sin":x.k})}><span className="t"><span>{x.nombre}</span><span className="m-monto">{pesos(x.monto)}</span></span><span className="barra"><i className={x.k==="__sin"?"ambar":""} style={{width:`${x.monto/max*100}%`}}/></span></button>)}{cats.length>6&&<button className="m-vermas" onClick={()=>setTodas(!todas)}>{todas?"Ver menos":`Ver las ${cats.length} categorías`}</button>}</Grupo>
    {tit.length>0&&<Grupo titulo="Quién gastó"><div className="m-quien"><div className="barra2">{tit.map(t=><i key={t.k} className={t.k==="Eve"?"eve":t.k==="Lauti"?"lau":"nn"} style={{width:`${t.monto/sumT*100}%`}}/>)}</div><div className="ley">{tit.map(t=><button key={t.k} onClick={()=>filtrar({quien:t.k})}><Punto c={t.k==="Eve"?"eve":t.k==="Lauti"?"lau":"nn"}/><span>{t.k}<b>{pesos(t.monto)}</b><small>{Math.round(t.monto/sumT*100)}%</small></span></button>)}</div></div></Grupo>}
    <Grupo titulo="Cómo se arma el gasto"><Total filas={[["Tarjetas",pesos(M.usaResumen?M.resumen:M.totTarjetas)],...(M.totReintegros?[["Reintegros",pesos(-M.totReintegros)]]:[]),["Transferencias y QR",pesos(M.totCuentas)],["Egresos fijos",pesos(M.totFijos)],["Viandas",pesos(M.totViandas)],["Limpieza",pesos(M.totLimpieza)],...(M.efectivo?[["Efectivo",pesos(M.efectivo)]]:[]),["Total",pesos(M.gastado),true]]}/><p className="m-nota">{M.usaResumen?"Las tarjetas salen de los resúmenes cargados.":M.terminado&&M.faltanResumenes.length?`Falta cargar el resumen de ${M.faltanResumenes.map(nombreTarjeta).join(", ")}. Mientras tanto se usan los consumos registrados.`:"Las tarjetas salen de los consumos registrados hasta hoy. Cuando termine el mes y estén todos los resúmenes, pasan a mandar esos totales."}</p></Grupo>
  </>;
}

const NOM_SERV={edesur:"Luz (Edesur)",aysa:"Agua (AySA)",metrogas:"Gas (Metrogas)",arqui:"Tasa SUM (ARQUI)"};
function porPagar({data,svc,M,cardSum,pk}){
  const o=[];const hoy=hoyLocal();
  cardSum.filter(c=>!c.paid&&(c.realCost>0||c.dueDate)).forEach(c=>o.push({k:"c"+c.id,t:nombreTarjeta(c.name),s:c.dueDate?`${c.dueDate<hoy?"Venció":"Vence"} el ${ddmm(c.dueDate)}${c.realCost>0?"":", falta cargar el resumen"}`:"Sin fecha de vencimiento",m:c.realCost>0?c.realCost:null,tono:c.dueDate&&c.dueDate<hoy?"rojo":"ambar",a:["pagos","tarjetas"],f:c.dueDate||"9"}));
  (data.expenses||[]).filter(e=>e.counted&&!e.paymentStatus&&e.amount>0).forEach(e=>o.push({k:"e"+e.id,t:partir(e.description)[0],s:"Egreso sin pagar",m:e.amount,tono:"ambar",a:["pagos","egresos"],f:"8"}));
  if(M.limpiezaPend>0)o.push({k:"l",t:"Limpieza",s:"Semanas sin pagar",m:M.limpiezaPend,tono:"ambar",a:["pagos","limpieza"],f:"8"});
  if(M.viandasPend>0)o.push({k:"v",t:"Viandas",s:"Semanas sin pagar",m:M.viandasPend,tono:"ambar",a:["pagos","viandas"],f:"8"});
  if(M.esActual)(svc.estado||[]).forEach(s=>{const v=Number(s.total_propio)||0;const it=s.items||{};
    if(v>0)o.push({k:"s"+s.servicio+s.cuenta,t:NOM_SERV[s.servicio]||s.servicio,s:"Figura impaga",m:v,tono:"rojo",a:["pagos","servicios"],f:"0"});
    else if(s.servicio==="aysa"&&it.saldo_vigente>0)o.push({k:"s"+s.servicio,t:NOM_SERV.aysa,s:"Saldo sin pagar",m:it.saldo_vigente,tono:"ambar",a:["pagos","servicios"],f:"7"})});
  if(M.esActual)(svc.impagas||[]).forEach(p=>o.push({k:"p"+p.comprobante,t:`Peaje ${p.concesionario}`,s:`Factura impaga, venció el ${ddmm(p.venc1)}`,m:p.monto2,tono:"rojo",a:["pagos","servicios"],f:"0"}));
  return o.sort((a,b)=>(a.tono==="rojo"?0:1)-(b.tono==="rojo"?0:1)||a.f.localeCompare(b.f));
}
const nombreTarjeta=n=>String(n||"Tarjeta").replace(/\s+(MAS\s*\$|800mil).*$/i,"").trim();
// "ALQUILER Se paga… — Actualiza cada 6 meses" → título corto + nota
const partir=d=>{const t=String(d||"").trim();if(!t)return["Sin descripción",""];const i=t.search(/\s[—–]\s|\s-\s|\s\(|:\s/);if(i>2&&i<60)return[t.slice(0,i),t.slice(i).replace(/^[\s—–\-:]+/,"")];if(t.length>46){const c=t.lastIndexOf(" ",44);return[t.slice(0,c>10?c:44)+"…",t]}return[t,""]};

/* ---------- Movimientos ---------- */
const FILTRO0={q:"",ver:"todo",cat:"",quien:"",medio:""};
function Movimientos({c,f,setF,abrir}){
  const{M,movs}=c;const hoy=hoyLocal();
  const lista=useMemo(()=>{
    let l=f.ver==="asignar"?M.pendientes:f.ver==="excluidos"?movs.filter(m=>m.asignacion==="excluido"||m.asignacion==="coraz"):M.pareja;
    if(f.ver==="sin"||f.cat==="sin")l=l.filter(m=>!m.categoria&&m.medio!=="reintegro");else if(f.cat)l=l.filter(m=>m.categoria===f.cat);
    if(f.quien)l=l.filter(m=>m.titular===f.quien);if(f.medio)l=l.filter(m=>m.medio===f.medio);
    if(f.q){const q=norm(f.q);l=l.filter(m=>norm(`${m.nombre} ${m.desc} ${m.nota} ${CATEGORIAS[m.categoria]||""} ${m.titular} ${m.cuenta||""} ${m.l4} ${Math.round(m.monto)}`).includes(q))}
    return l.slice().sort((a,b)=>b.dia.localeCompare(a.dia)||(b.fecha>a.fecha?1:-1));
  },[M,movs,f]);
  const dias=useMemo(()=>{const o=[];lista.forEach(m=>{const u=o[o.length-1];if(u&&u.dia===m.dia)u.l.push(m);else o.push({dia:m.dia,l:[m]})});return o},[lista]);
  const total=lista.reduce((s,m)=>s+m.monto,0);const t=(k,v)=>setF({...f,[k]:f[k]===v?FILTRO0[k]:v});
  const activo=JSON.stringify(f)!==JSON.stringify(FILTRO0);
  const Ch=({on,onClick,children,tono=""})=><button className={`m-chip ${on?"on":""} ${tono}`} aria-pressed={on} onClick={onClick}>{children}</button>;
  return<>
    <div className="m-filtros">
      <div className="m-buscar">{J.buscar({})}<input type="search" value={f.q} placeholder="Comercio, monto o persona" aria-label="Buscar movimientos" onChange={e=>setF({...f,q:e.target.value})}/></div>
      <div className="m-chips">
        {M.pendientes.length>0&&<Ch tono="ambar" on={f.ver==="asignar"} onClick={()=>setF({...f,cat:"",ver:f.ver==="asignar"?"todo":"asignar"})}>Sin asignar {M.pendientes.length}</Ch>}
        {M.sinCategoria.length>0&&<Ch tono="ambar" on={f.ver==="sin"||f.cat==="sin"} onClick={()=>setF({...f,cat:"",ver:f.ver==="sin"||f.cat==="sin"?"todo":"sin"})}>Sin categoría {M.sinCategoria.length}</Ch>}
        <Ch on={f.quien==="Lauti"} onClick={()=>t("quien","Lauti")}>Lauti</Ch><Ch on={f.quien==="Eve"} onClick={()=>t("quien","Eve")}>Eve</Ch>
        <Ch on={f.medio==="tarjeta"} onClick={()=>t("medio","tarjeta")}>Tarjetas</Ch><Ch on={f.medio==="cuenta"} onClick={()=>t("medio","cuenta")}>Transferencias</Ch><Ch on={f.medio==="reintegro"} onClick={()=>t("medio","reintegro")}>Reintegros</Ch>
        <select className={`m-chip ${f.cat&&f.cat!=="sin"?"on":""}`} aria-label="Categoría" value={f.cat==="sin"?"":f.cat} onChange={e=>setF({...f,cat:e.target.value,ver:f.ver==="sin"?"todo":f.ver})}><option value="">Categoría</option>{Object.entries(CATEGORIAS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
        <Ch on={f.ver==="excluidos"} onClick={()=>setF({...f,cat:"",ver:f.ver==="excluidos"?"todo":"excluidos"})}>Lo que no cuenta</Ch>
      </div>
      <p className="m-cuenta"><span>{lista.length} {lista.length===1?"movimiento":"movimientos"}, {pesos(total)}</span>{activo&&<button onClick={()=>setF(FILTRO0)}>Limpiar</button>}</p>
    </div>
    {f.ver==="asignar"&&<p className="m-nota suelta">Son pagos desde el saldo de Mercado Pago. Tocá cada uno para decir si es de ustedes o de CORAZ.</p>}
    {dias.map(d=><section key={d.dia} className="m-dia"><h2><span>{diaLargo(d.dia,hoy)}</span><span>{pesos(d.l.reduce((s,m)=>s+m.monto,0))}</span></h2><div className="m-lista">{d.l.map(m=><FilaMov key={m.id} m={m} abrir={abrir}/>)}</div></section>)}
    {lista.length===0&&<Vacio>{activo?"No hay movimientos con ese filtro.":"Todavía no hay movimientos este mes."}</Vacio>}
  </>;
}

/* ---------- Detalle de un movimiento ---------- */
const GENERICOS=/^(txt:(PAGO CON QR|MERPAGO\*MERCADOLIB\w*|MERPAGO\*VENTAS|VARIOS|\?)|mp:\?)$/i;
function HojaMov({c,m,cerrar}){
  const[rec,setRec]=useState(false);const[ocup,setOcup]=useState(false);
  const puede=m.contraparte&&!GENERICOS.test(m.contraparte);const reint=m.medio==="reintegro";
  const hacer=async(fn,msg)=>{setOcup(true);try{await fn();c.avisar(msg);cerrar()}catch(e){alert("No se pudo guardar: "+e.message)}setOcup(false)};
  return<Hoja titulo={m.nombre} cerrar={cerrar}>
    <p className="m-hoja-monto">{m.monto<0?"+":""}{fmtARS(Math.abs(m.monto))}{m.usd!=null&&<small>{fmtUSD(m.usd)}{m.sinTC?", falta cargar el tipo de cambio":""}</small>}</p>
    <dl className="m-datos"><div><dt>Fecha</dt><dd>{fmtFecha(m.dia)}{m.hora&&`, ${m.hora}`}</dd></div><div><dt>Pagó</dt><dd>{m.titular}</dd></div><div><dt>{m.medio==="cuenta"?"Cuenta":"Tarjeta"}</dt><dd>{m.cuenta||c.nombreL4(m.l4)||"Mercado Pago"}</dd></div>{m.cuota&&<div><dt>Cuotas</dt><dd>{m.cuota}</dd></div>}<div><dt>Figura como</dt><dd>{m.desc}</dd></div>{(m.nota||m.motivo)&&<div><dt>Nota</dt><dd>{m.nota||m.motivo}</dd></div>}</dl>
    {!reint&&<fieldset disabled={ocup} className="m-fs">
      <legend>¿De quién es el gasto?</legend>
      <Segmento value={m.asignacion} opciones={[["pareja","Nuestro"],["coraz","CORAZ"],["excluido","No cuenta"]]} onChange={a=>hacer(()=>c.asignarMov(m,a,rec&&puede),a==="pareja"?"Suma al gasto del mes":a==="coraz"?"Pasado a CORAZ":"Ya no cuenta")}/>
      {m.asignacion==="pareja"&&<><p className="leg">Categoría</p><div className="m-chips envuelve">{Object.entries(CATEGORIAS).filter(([k])=>k!=="negocio").map(([k,v])=><button key={k} type="button" className={`m-chip ${m.categoria===k?"on":""}`} onClick={()=>hacer(()=>c.categorizar(m,k,rec&&puede),`Categoría: ${v}`)}>{v}</button>)}</div></>}
      {puede?<Interruptor label="Recordarlo" ayuda={`Lo próximo de ${m.nombre} se clasifica solo.`} value={rec} onChange={setRec}/>:<p className="m-nota">Este nombre lo usan varios comercios, así que no se puede recordar.</p>}
    </fieldset>}
  </Hoja>;
}
function Hoja({titulo,cerrar,children}){
  const ref=useRef(null);
  useEffect(()=>{const k=e=>{if(e.key==="Escape")cerrar()};document.addEventListener("keydown",k);document.body.style.overflow="hidden";ref.current&&ref.current.focus();return()=>{document.removeEventListener("keydown",k);document.body.style.overflow=""}},[]);
  return<div className="m-velo" onClick={cerrar}><div className="m-hoja" role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} ref={ref} onClick={e=>e.stopPropagation()}><header><h2>{titulo}</h2><button aria-label="Cerrar" onClick={cerrar}>{I.x({width:20,height:20})}</button></header><div className="m-hoja-c">{children}</div></div></div>;
}

/* ---------- Pagos ---------- */
function Pagos({c}){
  const{M,data,cardSum,svc}=c;const cola=porPagar(c);const n=t=>cola.filter(x=>x.a[1]===t);
  const estado=t=>{const l=n(t);return l.length?{sub:l.length===1?`${l[0].t}: ${l[0].s.charAt(0).toLowerCase()+l[0].s.slice(1)}`:`${l.length} por pagar`,tono:l.some(x=>x.tono==="rojo")?"rojo":"ambar"}:null};
  const F=({t,nombre,monto,ok})=>{const e=estado(t);return<Fila izq={<Punto c={e?e.tono:"verde"}/>} titulo={nombre} sub={e?e.sub:ok} tono={e&&e.tono==="rojo"?"rojo":""} monto={monto} onClick={()=>ir("pagos",t)}/>};
  const pag=(data.expenses||[]).filter(e=>e.counted&&e.amount>0).length;
  return<>
    <Grupo titulo="Tarjetas"><F t="tarjetas" nombre="Resúmenes" monto={M.resumen>0?pesos(M.resumen):null} ok={M.resumen>0?"Todo pagado":"Sin resúmenes cargados todavía"}/><Fila izq={<Punto c="nn"/>} titulo="Consumo por tarjeta" sub={`${M.tarjetas.filter(t=>t.total>0).length} tarjetas con consumos`} monto={pesos(M.totTarjetas)} onClick={()=>ir("pagos","consumos")}/></Grupo>
    <Grupo titulo="De todos los meses"><F t="egresos" nombre="Egresos fijos" monto={pesos(M.totFijos)} ok={pag?"Todo pagado":"Nada cargado"}/><F t="limpieza" nombre="Limpieza" monto={pesos(M.totLimpieza)} ok="Todas las semanas pagadas"/><F t="viandas" nombre="Viandas" monto={pesos(M.totViandas)} ok="Todas las semanas pagadas"/><F t="servicios" nombre="Servicios y peajes" ok="Sin deuda"/><Fila izq={<Punto c="nn"/>} titulo="Efectivo no registrado" sub="Lo que no pasa por tarjeta ni cuenta" monto={pesos(M.efectivo)} onClick={()=>ir("pagos","efectivo")}/></Grupo>
  </>;
}
function Egresos({c}){
  const{data,update}=c;const[ab,setAb]=useState(null);
  const ed=(id,fn)=>update(d=>{const e=d.expenses.find(x=>x.id===id);if(e)fn(e);return d});
  const L=data.expenses||[];const g=[["Sin pagar",L.filter(e=>e.counted&&!e.paymentStatus)],["Pagados",L.filter(e=>e.counted&&e.paymentStatus)],["Van dentro de una tarjeta",L.filter(e=>!e.counted)]];
  const real=e=>e.debitoReal&&String(e.debitoReal.ultimo||"").slice(0,7)===c.pk?e.debitoReal.monto:null;
  return<>{g.map(([t,l])=>l.length>0&&<Grupo key={t} titulo={t}>{l.map(e=>{const[tit,nota]=partir(e.description);const mto=e.amount||real(e);return<Editable key={e.id} id={e.id} abierto={ab} setAbierto={setAb} izq={<Punto c={e.paymentStatus===1?"verde":e.paymentStatus===2?"lau":e.counted?"ambar":"nn"}/>} titulo={tit} sub={nota||(e.paymentStatus===2?"Débito automático":null)} monto={mto?pesos(mto):"—"}>
      <Campo label="Monto"><NI value={e.amount} onChange={v=>ed(e.id,x=>{x.amount=v})}/></Campo>
      <Campo label="Estado"><Segmento value={e.paymentStatus||0} opciones={[[0,"Sin pagar"],[1,"Pagado"],[2,"Débito"]]} onChange={v=>ed(e.id,x=>{x.paymentStatus=v})}/></Campo>
      {e.paymentStatus===2&&<Campo label="Tarjeta del débito"><select value={e.cardRef||""} onChange={ev=>ed(e.id,x=>{x.cardRef=ev.target.value})}><option value="">Elegí una tarjeta</option>{data.cards.map(k=><option key={k.id} value={k.name}>{nombreTarjeta(k.name)}</option>)}</select></Campo>}
      <Interruptor label="Suma al total del mes" ayuda="Apagalo si ya está dentro del resumen de una tarjeta." value={e.counted} onChange={v=>ed(e.id,x=>{x.counted=v})}/>
      <Interruptor label="Se repite todos los meses" value={e.persist!==false} onChange={v=>ed(e.id,x=>{x.persist=v})}/>
      <Campo label="Descripción y notas"><TA value={e.description} onChange={v=>ed(e.id,x=>{x.description=v})}/></Campo>
      <Campo label="Nº de comprobante"><TI value={e.receiptNumber||""} onChange={v=>ed(e.id,x=>{x.receiptNumber=v})}/></Campo>
      <Campo label="Link para pagar"><TI value={e.link||""} placeholder="https://" onChange={v=>ed(e.id,x=>{x.link=v})}/></Campo>
      <div className="m-acc">{e.link&&<a className="m-btn" href={e.link} target="_blank" rel="noopener">Abrir el link</a>}<Borrar que="este egreso" onClick={()=>update(d=>{d.expenses=d.expenses.filter(x=>x.id!==e.id);return d})}/></div>
    </Editable>})}</Grupo>)}
    <Agregar onClick={()=>{const id=uid();update(d=>{d.expenses.push({id,description:"",amount:0,counted:true,persist:true,link:"",receiptNumber:"",paymentStatus:0});return d});setAb(id)}}>Agregar egreso</Agregar>
    <Total filas={[["Suman al mes",fmtARS(c.M.totFijos),true]]}/></>;
}
function Resumenes({c}){
  const{cardSum,update,data}=c;const[ab,setAb]=useState(null);const inp=useRef({});
  const ed=(id,fn)=>update(d=>{const k=d.cards.find(x=>x.id===id);if(k)fn(k);return d});const hoy=hoyLocal();
  return<><Grupo>{cardSum.map((k,i)=>{const venc=k.dueDate&&!k.paid&&k.dueDate<hoy;return<Editable key={k.id} id={k.id} abierto={ab} setAbierto={setAb} izq={<Punto c={k.paid?"verde":venc?"rojo":k.dueDate||k.totalResumen?"ambar":"nn"}/>} titulo={nombreTarjeta(k.name)} sub={k.paid?`Pagada${k.paidAt?" el "+new Date(k.paidAt).toLocaleDateString("es-AR",{day:"numeric",month:"numeric"}):""}`:k.dueDate?`${venc?"Venció":"Vence"} el ${ddmm(k.dueDate)}`:k.totalResumen?"Sin pagar":"Sin resumen"} tono={venc?"rojo":""} monto={k.realCost?pesos(k.realCost):"—"}>
      <Campo label="Total del resumen"><NI value={k.totalResumen} onChange={v=>ed(k.id,x=>{x.totalResumen=v})}/></Campo>
      <Campo label="Vencimiento"><input type="date" value={k.dueDate||""} onChange={e=>ed(k.id,x=>{x.dueDate=e.target.value})}/></Campo>
      <Interruptor label="Pagada" value={k.paid} onChange={v=>ed(k.id,x=>{x.paid=v;x.paidAt=v?new Date().toISOString():null})}/>
      <Campo label="Comisión bonificada"><Segmento value={k.commissionStatus||(k.commissionBonified?"yes":"pending")} opciones={[["pending","Sin revisar"],["yes","Sí"],["no","No"]]} onChange={v=>ed(k.id,x=>{x.commissionStatus=v;x.commissionBonified=v==="yes";x.commissionBonifiedAt=v==="yes"?new Date().toISOString():null})}/></Campo>
      <div className="m-sub"><p className="leg">Lo que pagan otros</p>{(data.cards[i]?.deductions||[]).map((d0,j)=><div key={d0.id} className="m-par"><TI value={d0.responsible} placeholder="Quién" onChange={v=>ed(k.id,x=>{x.deductions[j].responsible=v})}/><NI value={d0.amount} onChange={v=>ed(k.id,x=>{x.deductions[j].amount=v})}/><button aria-label="Quitar" onClick={()=>ed(k.id,x=>{x.deductions=x.deductions.filter((_,z)=>z!==j)})}>{I.x({width:18,height:18})}</button></div>)}<button className="m-link" onClick={()=>ed(k.id,x=>{x.deductions.push({id:uid(),responsible:"",amount:0,persist:true})})}>Agregar</button></div>
      <Total filas={[["Resumen",fmtARS(k.totalResumen)],["Pagan otros",fmtARS(-k.totalDed)],["Pagan ustedes",fmtARS(k.realCost),true]]}/>
      <div className="m-sub"><p className="leg">Resumen en PDF</p>{(k.files||[]).map(fn=><div key={fn} className="m-arch"><a href={c.fileUrl(fn)} target="_blank" rel="noopener">{fn}</a><button aria-label={`Borrar ${fn}`} onClick={()=>{if(confirm(`¿Borrar ${fn}?`))c.deleteCardFile(i,fn)}}>{I.trash({width:16,height:16})}</button></div>)}<input type="file" hidden ref={el=>inp.current[k.id]=el} onChange={e=>{Array.from(e.target.files||[]).forEach(f=>c.uploadCardFile(i,f));e.target.value=""}}/><button className="m-btn" disabled={c.uploading} onClick={()=>inp.current[k.id].click()}>{c.uploading?"Subiendo…":"Subir resumen"}</button></div>
      <Campo label="Nombre"><TI value={k.name} onChange={v=>ed(k.id,x=>{x.name=v})}/></Campo>
      <Campo label="Plásticos que entran en este resumen" ayuda="Los últimos 4 números, separados por coma. Sirve para saber qué resumen falta."><TI value={k.last4||""} placeholder="7407, 0061" onChange={v=>ed(k.id,x=>{x.last4=v.toUpperCase()})}/></Campo>
      <Interruptor label="Se repite todos los meses" value={k.persist!==false} onChange={v=>ed(k.id,x=>{x.persist=v})}/>
      <div className="m-acc">{k.dueDate&&<a className="m-btn" href={gcalDueUrl(k,c.gcalUser,c.gcalSrc)} target="_blank" rel="noopener">Agendar vencimiento</a>}<Borrar que="esta tarjeta" onClick={()=>update(d=>{d.cards=d.cards.filter(x=>x.id!==k.id);return d})}/></div>
    </Editable>})}</Grupo>
    <Agregar onClick={()=>{const id=uid();update(d=>{d.cards.push({id,name:"",totalResumen:0,paid:false,persist:true,deductions:[]});return d});setAb(id)}}>Agregar tarjeta</Agregar><Total filas={[["Total de resúmenes",fmtARS(c.M.resumen),true]]}/></>;
}
function Consumos({c,filtrar}){
  const{M,update}=c;const[ab,setAb]=useState(null);
  const ed=(id,fn)=>update(d=>{const k=d.consumosTiempoReal.tarjetas.find(x=>x.id===id);if(k)fn(k);return d});
  const orden=M.tarjetas.slice().sort((a,b)=>b.total-a.total);
  return<><Grupo accion={<button className="m-link" disabled={c.syncing} onClick={c.runSyncNow}>{c.syncing?"Actualizando…":"Actualizar"}</button>} titulo="Este mes">{orden.map(t=><Editable key={t.id} id={t.id} abierto={ab} setAbierto={setAb} titulo={(t.nombre||"Sin nombre").replace(/\s*\(\d{4}\)$/,"")} sub={[t.l4,t.autos.length+t.manuales.length?`${t.autos.length+t.manuales.length} consumos`:"sin consumos",t.totCuotas?`cuotas ${pesos(t.totCuotas)}`:"",t.devuelto?`devolvieron ${pesos(t.devuelto)}`:""].filter(Boolean).join(", ")} monto={pesos(t.total)}>
      {t.limite>0&&<div className="m-lim"><span className="barra"><i className={t.total/t.limite>.95?"rojo":""} style={{width:`${Math.min(100,t.total/t.limite*100)}%`}}/></span><span>Usado {Math.round(t.total/t.limite*100)}% de {pesos(t.limite)}</span></div>}
      {t.cuotasMes.map((q,i)=><div key={i} className="m-linea"><span>{nombreLindo(q.detalle)}<small>Cuota {q.num} de {q.total}{q.num===q.total?", es la última":""}</small></span><span>{pesos(q.monto)}</span></div>)}
      {t.manuales.map((m,j)=><div key={m.id} className="m-sub"><div className="m-par"><TI value={m.desc} placeholder="Descripción" onChange={v=>ed(t.id,x=>{x.manuales[j].desc=v})}/><NI value={m.monto} onChange={v=>ed(t.id,x=>{x.manuales[j].monto=v})}/><button aria-label="Quitar" onClick={()=>{if(confirm("¿Borrar este consumo cargado a mano?"))ed(t.id,x=>{x.manuales=x.manuales.filter((_,z)=>z!==j)})}}>{I.x({width:18,height:18})}</button></div><input type="date" value={m.fecha||""} onChange={e=>ed(t.id,x=>{x.manuales[j].fecha=e.target.value})}/></div>)}
      <div className="m-acc">{t.autos.length>0&&<button className="m-btn" onClick={()=>filtrar({q:t.l4})}>Ver los {t.autos.length} consumos</button>}<button className="m-btn" onClick={()=>ed(t.id,x=>{(x.manuales=x.manuales||[]).push({id:uid(),fecha:hoyLocal(),desc:"",cuota:"",monto:0})})}>Agregar uno a mano</button></div>
      <Campo label="Nombre"><TI value={t.nombre} onChange={v=>ed(t.id,x=>{x.nombre=v})}/></Campo>
      <div className="m-dos"><Campo label="Últimos 4"><TI value={t.last4} onChange={v=>ed(t.id,x=>{x.last4=v.toUpperCase().replace(/[^0-9A-Z]/g,"").slice(0,4)})}/></Campo><Campo label="Límite"><NI value={t.limite} onChange={v=>ed(t.id,x=>{x.limite=v})}/></Campo></div>
      <Borrar que={`la tarjeta ${t.nombre}`} onClick={()=>update(d=>{d.consumosTiempoReal.tarjetas=d.consumosTiempoReal.tarjetas.filter(x=>x.id!==t.id);return d})}/>
    </Editable>)}{M.totSinTarjeta>0&&<Fila titulo="De tarjetas que no están en la lista" sub="Suman al total. Agregá la tarjeta para verlos aparte." tono="ambar" monto={pesos(M.totSinTarjeta)}/>}</Grupo>
    <Agregar onClick={()=>{const id=uid();update(d=>{if(!d.consumosTiempoReal)d.consumosTiempoReal={tarjetas:[]};d.consumosTiempoReal.tarjetas.push({id,nombre:"",last4:"",limite:0,manuales:[]});return d});setAb(id)}}>Agregar tarjeta</Agregar><Total filas={[["Consumos",pesos(M.totTarjetas)],...(M.totReintegros?[["Reintegros",pesos(-M.totReintegros)]]:[]),["Total",pesos(M.totTarjetas-M.totReintegros),true]]}/></>;
}
function Limpieza({c}){
  const{data,update,M}=c;const[ab,setAb]=useState(null);const cl=data.cleaning||{weeks:[]};
  const ed=(id,fn)=>update(d=>{const w=d.cleaning.weeks.find(x=>x.id===id);if(w)fn(w);return d});
  return<><Grupo>{cl.weeks.map((w,i)=><Editable key={w.id} id={w.id} abierto={ab} setAbierto={setAb} izq={<Punto c={w.paid?"verde":"ambar"}/>} titulo={/^\d+$/.test(w.label||"")?`Semana del ${w.label}`:w.label||`Semana ${i+1}`} sub={w.paid?"Pagada":"Sin pagar"} monto={pesos((w.pay||0)+(w.transport||0))}>
      <Interruptor label="Pagada" value={w.paid} onChange={v=>ed(w.id,x=>{x.paid=v})}/>
      <div className="m-dos"><Campo label="Pago"><NI value={w.pay} onChange={v=>ed(w.id,x=>{x.pay=v})}/></Campo><Campo label="Transporte"><NI value={w.transport} onChange={v=>ed(w.id,x=>{x.transport=v})}/></Campo></div>
      <Campo label="Semana"><TI value={w.label} onChange={v=>ed(w.id,x=>{x.label=v})}/></Campo><Borrar que="esta semana" onClick={()=>update(d=>{d.cleaning.weeks=d.cleaning.weeks.filter(x=>x.id!==w.id);return d})}/>
    </Editable>)}</Grupo><Agregar onClick={()=>{const id=uid();update(d=>{if(!d.cleaning)d.cleaning={agreement:"",weeks:[]};d.cleaning.weeks.push({id,label:`Semana ${d.cleaning.weeks.length+1}`,pay:0,transport:0,persist:true});return d});setAb(id)}}>Agregar semana</Agregar>
    <Total filas={[["Pagado",fmtARS(M.totLimpieza-M.limpiezaPend)],["Total del mes",fmtARS(M.totLimpieza),true]]}/>
    <Grupo titulo="Acuerdo"><div className="m-form solo"><TA value={cl.agreement||""} onChange={v=>update(d=>{if(!d.cleaning)d.cleaning={agreement:"",weeks:[]};d.cleaning.agreement=v;return d})}/><button className="m-btn" onClick={()=>c.doShot("shot-limpieza",`limpieza-${c.pk}.png`)}>{c.shotMsg||"Copiar detalle como imagen"}</button></div></Grupo></>;
}

function Viandas({c}){
  const{V,M,vi}=c;const[ab,setAb]=useState(null);const sin=V.ent.filter(w=>!w.paid);const idx=w=>(vi.entregas||[]).findIndex(z=>z.id===w.id);
  const elegidas=sin.filter(w=>V.viSel[w.id]);const aPagar=elegidas.reduce((s,w)=>s+(w.unidades||0)*V.pu,0);
  return<><Grupo titulo="Semanas" accion={<button className="m-link" onClick={V.generarSemanas}>Completar el mes</button>}>{V.ent.map(w=><Editable key={w.id} id={w.id} abierto={ab} setAbierto={setAb} izq={<Punto c={w.paid?"verde":"ambar"}/>} titulo={w.desde?`Semana del ${ddmm(w.desde)}`:"Semana sin fecha"} sub={`${w.unidades||0} viandas, ${w.paid?`pagada el ${ddmm(w.fecha)}`:"sin pagar"}`} monto={pesos(M.costoVianda(w))}>
      {!w.paid&&<div className="m-dos"><Campo label="Lunes"><input type="date" value={w.desde||""} onChange={e=>V.upd(x=>{x.entregas[idx(w)].desde=e.target.value})}/></Campo><Campo label="Viandas"><NI prefix="" value={w.unidades||0} onChange={v=>V.upd(x=>{x.entregas[idx(w)].unidades=v})}/></Campo></div>}
      {w.paid?<p className="m-nota sin">Está dentro de un pago. Para cambiarla o borrarla, anulá el pago primero.</p>:<Borrar que="esta semana" onClick={()=>V.upd(x=>{x.entregas=x.entregas.filter(z=>z.id!==w.id)})}/>}
    </Editable>)}</Grupo><Agregar onClick={V.agregarSemana}>Agregar semana</Agregar>
    {sin.length>0&&<Grupo titulo="Registrar un pago"><div className="m-form solo">{sin.map(w=><Interruptor key={w.id} label={`Semana del ${ddmm(w.desde)}`} ayuda={pesos((w.unidades||0)*V.pu)} value={!!V.viSel[w.id]} onChange={v=>V.setViSel(p=>({...p,[w.id]:v}))}/>)}{elegidas.length>0&&<><Campo label="Fecha del pago"><input type="date" value={V.viFechaPago} onChange={e=>V.setViFechaPago(e.target.value)}/></Campo><button className="m-btn lleno" onClick={V.registrarPago}>Registrar {pesos(aPagar)}</button></>}</div></Grupo>}
    {V.pagos.length>0&&<Grupo titulo="Pagos">{V.pagos.map(p=><Editable key={p.id} id={p.id} abierto={ab} setAbierto={setAb} titulo={fmtFecha(p.fecha)} sub={`Semanas del ${V.semanasTxt(V.pagoWeeks(p))}`} monto={pesos(p.monto)}><div className="m-acc"><button className="m-btn" onClick={()=>c.doShot(`shot-pago-${p.id}`,`viandas-pago-${p.fecha}.png`)}>Copiar comprobante</button><button className="m-btn" onClick={()=>V.copiarConcepto(p)}>Copiar concepto</button><button className="m-borrar" onClick={()=>V.anularPago(p.id)}>Anular el pago</button></div>{c.shotMsg&&<p className="m-nota sin">{c.shotMsg}</p>}</Editable>)}</Grupo>}
    <Total filas={[["Viandas",ent(c.viUnits)],["Pagado",pesos(M.totViandas-M.viandasPend)],["Total del mes",pesos(M.totViandas),true]]}/>
    <Grupo titulo="Precio y acuerdo"><div className="m-form solo"><Campo label="Precio de cada vianda" ayuda="Las semanas ya pagadas mantienen el precio con el que se pagaron."><NI value={V.pu} onChange={v=>V.upd(x=>{x.precioUnit=v})}/></Campo><Campo label="Acuerdo"><TA value={vi.nota||""} onChange={v=>V.upd(x=>{x.nota=v})}/></Campo><button className="m-btn" onClick={()=>c.doShot("shot-viandas",`viandas-${c.pk}.png`)}>Copiar detalle del mes</button></div></Grupo></>;
}
const AUTOS={HPA724:"Meriva",BZI513:"Clio",TUV836:"Renault 18"};
function Servicios({c}){
  const{svc,M}=c;const hoy=hoyLocal();if(!svc.cargado)return<Vacio>Cargando…</Vacio>;if(svc.error)return<Vacio>No se pudieron leer los servicios: {svc.error}</Vacio>;
  const hace=t=>{const h=Math.round((Date.now()-new Date(t))/36e5);return h<24?`hace ${h} h`:`hace ${Math.round(h/24)} días`};
  const est=s=>{const it=s.items||{},v=Number(s.total_propio)||0;
    if(v>0)return{c:"rojo",t:"Impago",m:v};
    if(s.servicio==="aysa"){const p=(it.cupones||[]).filter(x=>/proceso/i.test(x.estado||"")).reduce((a,x)=>a+x.monto,0);if(p)return{c:"ambar",t:"Pago en proceso",m:p};if(it.saldo_vigente>0)return{c:"ambar",t:"Saldo sin pagar",m:it.saldo_vigente}}
    if(s.servicio==="metrogas"&&!it.debito_automatico)return{c:"verde",t:"Sin deuda, no tiene débito automático"};
    if(s.servicio==="arqui"){const p=(Array.isArray(it)?it:[]).filter(x=>!x.excluida&&x.saldo>0);if(p.length)return{c:p.some(x=>x.vencimiento&&x.vencimiento<hoy)?"rojo":"ambar",t:"Sin pagar",m:p.reduce((a,x)=>a+x.saldo,0)}}
    return{c:"verde",t:"Sin deuda"}};
  const pe=svc.peajesMes,tot=pe.reduce((a,r)=>a+Number(r.total||0),0),tr=pe.reduce((a,r)=>a+Number(r.trabajo||0),0);
  const por={};svc.consumos.forEach(x=>{(por[x.servicio]=por[x.servicio]||[]).push(x)});
  const nom=s=>NOM_SERV[s]||s.charAt(0).toUpperCase()+s.slice(1);
  return<><Grupo titulo="Cómo está cada cuenta">{svc.estado.map(s=>{const e=est(s);return<Fila key={s.servicio+s.cuenta} izq={<Punto c={e.c}/>} titulo={nom(s.servicio)+(s.items&&s.items.casa?` (${s.items.casa})`:"")} sub={`${e.t}, dato de ${hace(s.consultado_at)}`} tono={e.c==="rojo"?"rojo":""} monto={e.m?pesos(e.m):null}/>})}</Grupo>
    {svc.impagas.length>0&&<Grupo titulo="Peajes impagos">{svc.impagas.map(p=><Fila key={p.comprobante} izq={<Punto c="rojo"/>} titulo={`${p.concesionario} ${p.comprobante}`} sub={`Venció el ${ddmm(p.venc1)}`} tono="rojo" monto={pesos(p.monto2)}/>)}</Grupo>}
    {svc.facturas.length>0&&<Grupo titulo={`Facturas que vencen en ${MONTHS[c.month].toLowerCase()}`}>{svc.facturas.slice().sort((a,b)=>(a.venc1||"").localeCompare(b.venc1||"")).map(f=><Fila key={f.servicio+f.numero} titulo={nom(f.servicio)} sub={`${f.venc1<hoy?"Venció":"Vence"} el ${ddmm(f.venc1)}`} monto={pesos(f.monto)}/>)}</Grupo>}
    <Grupo titulo="Peajes del mes">{pe.length===0?<Vacio>Sin pasadas todavía. TelePASE las publica con unos días de demora.</Vacio>:<>{pe.map(r=><Fila key={r.patente} titulo={AUTOS[r.patente]||r.patente} sub={`${r.pasadas} ${r.pasadas===1?"pasada":"pasadas"}${Number(r.bonificado)?`, bonificaron ${pesos(r.bonificado)}`:""}`} monto={pesos(r.total)}/>)}<Total filas={[["Para ir al trabajo",pesos(tr)],["Total",pesos(tot),true]]}/></>}{svc.sinBonif.length>0&&<p className="m-nota">{svc.sinBonif.length} {svc.sinBonif.length===1?"vuelta salió":"vueltas salieron"} sin la bonificación de tramo corto. Son {pesos(svc.sinBonif.reduce((a,r)=>a+r.tarifa/2,0))} para reclamarle a AUBASA.</p>}</Grupo>
    {Object.keys(por).length>0&&<Grupo titulo="Consumo de los últimos meses">{Object.entries(por).map(([s,l])=>{const u=l.slice(-6),mx=Math.max(...u.map(x=>x.consumo),1);return<div key={s} className="m-cons"><p>{nom(s)}</p><div>{u.map(x=><span key={x.fecha}><b>{Math.round(x.consumo)}</b><i style={{height:`${Math.max(4,x.consumo/mx*56)}px`}}/><small>{MONTHS[Number(x.fecha.slice(5,7))-1].slice(0,3).toLowerCase()}</small></span>)}</div><small>{u[0].unidad}</small></div>})}</Grupo>}
    <p className="m-nota">Se actualiza solo los lunes y jueves. Los montos ya están dentro de las tarjetas o de los egresos fijos.</p></>;
}

/* ---------- Cuentas ---------- */
function Cuentas({c}){
  const{data,M,dr,totalInc,alEve,alLau,alEveDed,alLauDed}=c;const ah=(data.savings&&data.savings.accounts)||[];const bb=data.bankBalances||[];
  const s=(l,k)=>l.reduce((a,x)=>a+(x[k]||0),0);const aA=s(ah,"amountARS"),aU=s(ah,"amountUSD");const max=Math.max(1,...ah.map(a=>(a.amountARS||0)+(a.amountUSD||0)*dr));
  const re=(data.reimbursements||[]).filter(r=>r.status!=="received").reduce((a,r)=>a+(r.amount||0),0);
  return<>
    <section className="m-ahorro"><p className="l">Ahorrado</p><p className="n">{pesos(aA)}</p>{aU>0&&<p className="s">y {fmtUSD(aU)}</p>}<div className="fr">{ah.filter(a=>a.amountARS||a.amountUSD).sort((a,b)=>(b.amountARS||0)+(b.amountUSD||0)*dr-(a.amountARS||0)-(a.amountUSD||0)*dr).map(a=><button key={a.id} onClick={()=>ir("cuentas","ahorros")}><Frasco chico pct={((a.amountARS||0)+(a.amountUSD||0)*dr)/max}/><span>{a.name||"Sin nombre"}</span><b>{a.amountARS?pesos(a.amountARS):fmtUSD(a.amountUSD)}</b></button>)}</div></section>
    <Grupo titulo="Este mes"><Fila titulo="Ingresos" sub={`${(data.incomes||[]).filter(i=>i.amount).length} cobros`} monto={pesos(totalInc)} onClick={()=>ir("cuentas","ingresos")}/><Fila titulo="Saldos disponibles" sub={bb.length?`${bb.length} cuentas`:"Sin cargar"} monto={pesos(s(bb,"amountARS"))} onClick={()=>ir("cuentas","saldos")}/><Fila titulo="Ahorros" sub={`${ah.length} cuentas`} monto={pesos(aA)} onClick={()=>ir("cuentas","ahorros")}/><Fila titulo="Dólar de referencia" sub={dr?null:"Sin cargar: los consumos en dólares no suman"} tono={dr?"":"rojo"} monto={dr?pesos(dr):"—"} onClick={()=>ir("cuentas","dolar")}/></Grupo>
    <Grupo titulo="Además"><Fila titulo="Reintegros a cobrar" monto={pesos(re)} onClick={()=>ir("cuentas","reintegros")}/><Fila titulo="Mensualidad de Eve" monto={pesos(alEve.total-alEveDed)} onClick={()=>ir("cuentas","mensualidad-eve")}/><Fila titulo="Mensualidad de Lauti" monto={pesos(alLau.total-alLauDed)} onClick={()=>ir("cuentas","mensualidad-lauti")}/></Grupo></>;
}
function Ingresos({c}){
  const{data,update}=c;const[ab,setAb]=useState(null);const ed=(id,fn)=>update(d=>{const e=d.incomes.find(x=>x.id===id);if(e)fn(e);return d});
  return<><Grupo>{data.incomes.map(i=><Editable key={i.id} id={i.id} abierto={ab} setAbierto={setAb} izq={<Punto c={i.person==="Evelyn"?"eve":"lau"}/>} titulo={partir(i.description)[0]} sub={i.person==="Evelyn"?"Eve":"Lauti"} monto={i.amount?pesos(i.amount):"—"}>
      <Campo label="Monto" ayuda={c.dr>0?fmtUSD(c.toUSD(i.amount)):null}><NI value={i.amount} onChange={v=>ed(i.id,x=>{x.amount=v})}/></Campo><Campo label="Quién cobró"><Segmento value={i.person} opciones={[["Evelyn","Eve"],["Lautaro","Lauti"]]} onChange={v=>ed(i.id,x=>{x.person=v})}/></Campo><Campo label="Descripción"><TA value={i.description} onChange={v=>ed(i.id,x=>{x.description=v})}/></Campo><Interruptor label="Se repite todos los meses" value={i.persist!==false} onChange={v=>ed(i.id,x=>{x.persist=v})}/><Borrar que="este ingreso" onClick={()=>update(d=>{d.incomes=d.incomes.filter(x=>x.id!==i.id);return d})}/>
    </Editable>)}</Grupo><Agregar onClick={()=>{const id=uid();update(d=>{d.incomes.push({id,person:"Lautaro",description:"",amount:0,persist:true});return d});setAb(id)}}>Agregar ingreso</Agregar><Total filas={[["Eve",fmtARS(c.incEve)],["Lauti",fmtARS(c.incLau)],["Total",fmtARS(c.totalInc),true]]}/></>;
}
function CuentasLista({c,clave,que}){
  const{data,update}=c;const[ab,setAb]=useState(null);const esAh=clave==="ahorros";
  const L=esAh?((data.savings&&data.savings.accounts)||[]):(data.bankBalances||[]);const get=d=>{if(esAh){if(!d.savings)d.savings={accounts:[]};return d.savings.accounts}if(!d.bankBalances)d.bankBalances=[];return d.bankBalances};
  const ed=(id,fn)=>update(d=>{const e=get(d).find(x=>x.id===id);if(e)fn(e);return d});const sac=id=>update(d=>{const n=get(d).filter(x=>x.id!==id);if(esAh)d.savings.accounts=n;else d.bankBalances=n;return d});
  const s=k=>L.reduce((a,x)=>a+(x[k]||0),0);
  return<><Grupo>{L.map(a=><Editable key={a.id} id={a.id} abierto={ab} setAbierto={setAb} titulo={a.name||"Sin nombre"} sub={a.asOf?`Al ${ddmm(a.asOf)}`:a.nota||null} monto={a.amountARS||!a.amountUSD?pesos(a.amountARS):fmtUSD(a.amountUSD)}>
      <div className="m-dos"><Campo label="Pesos"><NI value={a.amountARS} onChange={v=>ed(a.id,x=>{x.amountARS=v;if(!esAh)x.asOf=hoyLocal()})}/></Campo><Campo label="Dólares"><NI prefix="US$" value={a.amountUSD} onChange={v=>ed(a.id,x=>{x.amountUSD=v})}/></Campo></div>
      {!esAh&&<Campo label="Saldo al día"><input type="date" value={a.asOf||""} onChange={e=>ed(a.id,x=>{x.asOf=e.target.value})}/></Campo>}
      <Campo label="Nombre"><TI value={a.name} onChange={v=>ed(a.id,x=>{x.name=v})}/></Campo>{a.nota&&<p className="m-nota">{a.nota}</p>}<Interruptor label="Se repite todos los meses" value={a.persist!==false} onChange={v=>ed(a.id,x=>{x.persist=v})}/><Borrar que="esta cuenta" onClick={()=>sac(a.id)}/>
    </Editable>)}</Grupo><Agregar onClick={()=>{const id=uid();update(d=>{get(d).push({id,name:"",amountARS:0,amountUSD:0,persist:true,...(esAh?{}:{asOf:hoyLocal()})});return d});setAb(id)}}>Agregar cuenta</Agregar><Total filas={[["Dólares",fmtUSD(s("amountUSD"))],["Pesos",fmtARS(s("amountARS")),true]]}/></>;
}
function Mensualidad({c,k}){
  const a=c.data[k]||{total:0,deductions:[]};const ed=fn=>c.update(d=>{if(!d[k])d[k]={total:0,deductions:[]};fn(d[k]);return d});const ded=(a.deductions||[]).reduce((s,x)=>s+(x.amount||0),0);
  return<Grupo><div className="m-form solo"><Campo label="Mensualidad"><NI value={a.total} onChange={v=>ed(x=>{x.total=v})}/></Campo><div className="m-sub"><p className="leg">Descuentos</p>{(a.deductions||[]).map((x,i)=><div key={x.id} className="m-par"><TI value={x.description} placeholder="Concepto" onChange={v=>ed(y=>{y.deductions[i].description=v})}/><NI value={x.amount} onChange={v=>ed(y=>{y.deductions[i].amount=v})}/><button aria-label="Quitar" onClick={()=>ed(y=>{y.deductions=y.deductions.filter((_,j)=>j!==i)})}>{I.x({width:18,height:18})}</button></div>)}<button className="m-link" onClick={()=>ed(y=>{y.deductions.push({id:uid(),description:"",amount:0})})}>Agregar</button></div><Total filas={[["Descuentos",fmtARS(-ded)],["A cobrar",fmtARS(a.total-ded),true]]}/></div></Grupo>;
}
function Reintegros({c}){
  const{data,update}=c;const[ab,setAb]=useState(null);const L=data.reimbursements||[];const ed=(id,fn)=>update(d=>{const e=d.reimbursements.find(x=>x.id===id);if(e)fn(e);return d});
  return<>{L.length===0?<Vacio>No hay reintegros a cobrar. Los del BBVA y Companion se registran solos en Movimientos.</Vacio>:<Grupo>{L.map(r=><Editable key={r.id} id={r.id} abierto={ab} setAbierto={setAb} izq={<Punto c={r.status==="received"?"verde":"ambar"}/>} titulo={r.concept||"Sin concepto"} sub={r.status==="received"?"Cobrado":"A cobrar"} monto={pesos(r.amount)}><Campo label="Monto"><NI value={r.amount} onChange={v=>ed(r.id,x=>{x.amount=v})}/></Campo><Interruptor label="Cobrado" value={r.status==="received"} onChange={v=>ed(r.id,x=>{x.status=v?"received":"pending";x.receivedAt=v?new Date().toISOString():null})}/><Campo label="Concepto"><TI value={r.concept} onChange={v=>ed(r.id,x=>{x.concept=v})}/></Campo><Borrar que="este reintegro" onClick={()=>update(d=>{d.reimbursements=d.reimbursements.filter(x=>x.id!==r.id);return d})}/></Editable>)}</Grupo>}<Agregar onClick={()=>{const id=uid();update(d=>{if(!d.reimbursements)d.reimbursements=[];d.reimbursements.push({id,concept:"",amount:0,status:"pending",cardRef:"",persist:false});return d});setAb(id)}}>Agregar reintegro</Agregar></>;
}

/* ---------- Más ---------- */
function Notas({c}){
  const{data,update}=c;const[ab,setAb]=useState(null);const ed=(id,fn)=>update(d=>{const e=d.notes.find(x=>x.id===id);if(e)fn(e);return d});
  return<><Grupo>{(data.notes||[]).map(n=><Editable key={n.id} id={n.id} abierto={ab} setAbierto={setAb} titulo={n.title||"Sin título"} sub={(n.content||"").replace(/\s+/g," ").trim().slice(0,90)||"Vacía"}><Campo label="Título"><TI value={n.title} onChange={v=>ed(n.id,x=>{x.title=v})}/></Campo><Campo label="Contenido"><TA value={n.content||""} onChange={v=>ed(n.id,x=>{x.content=v})}/></Campo><Interruptor label="Se repite todos los meses" value={n.persist!==false} onChange={v=>ed(n.id,x=>{x.persist=v})}/><Borrar que="esta anotación" onClick={()=>update(d=>{d.notes=d.notes.filter(x=>x.id!==n.id);return d})}/></Editable>)}</Grupo><Agregar onClick={()=>{const id=uid();update(d=>{if(!d.notes)d.notes=[];d.notes.push({id,title:"",content:"",persist:true});return d});setAb(id)}}>Agregar anotación</Agregar></>;
}
function Mas({c}){
  return<><Grupo><Fila titulo="Anotaciones" sub={`${(c.data.notes||[]).length} guardadas`} onClick={()=>ir("mas","notas")}/><Fila titulo="Archivos del mes" sub={`${c.archivos} archivos`} onClick={()=>ir("mas","archivos")}/><Fila titulo="Respaldo y calendario" onClick={()=>ir("mas","ajustes")}/></Grupo>
  <Grupo><button className="m-fila" onClick={()=>supabase.auth.signOut()}><span className="m-fila-txt"><span className="m-fila-tit rojo">Cerrar sesión</span></span></button></Grupo></>;
}

/* ---------- Buscador general ---------- */
const SECCIONES=[["Egresos fijos","pagos","egresos","alquiler luz gas agua internet seguro patente facultad gimnasio"],["Resúmenes de tarjeta","pagos","tarjetas","vencimiento visa mastercard galicia bbva mercado pago comision pdf"],["Consumo por tarjeta","pagos","consumos","cuotas limite tiempo real"],["Limpieza","pagos","limpieza","semanas transporte"],["Viandas","pagos","viandas","comida almuerzo"],["Servicios y peajes","pagos","servicios","edesur aysa metrogas arqui telepase aubasa autopista"],["Efectivo no registrado","pagos","efectivo",""],["Ingresos","cuentas","ingresos","sueldo aguinaldo blanco negro variable cobro"],["Ahorros","cuentas","ahorros","frasco dolares meta"],["Saldos disponibles","cuentas","saldos","banco liquido conciliacion personal pay naranja"],["Dólar de referencia","cuentas","dolar","tipo de cambio cotizacion"],["Reintegros a cobrar","cuentas","reintegros","devolucion veterinaria"],["Mensualidad de Eve","cuentas","mensualidad-eve",""],["Mensualidad de Lauti","cuentas","mensualidad-lauti",""],["Movimientos","movimientos",null,"consumos gastos compras"],["Anotaciones","mas","notas","cbu alias nota"],["Archivos del mes","mas","archivos","pdf"],["Respaldo y calendario","mas","ajustes","exportar importar backup google"]];
function Buscador({c,cerrar,abrir}){
  const[q,setQ]=useState("");const[otros,setOtros]=useState([]);const ref=useRef(null);
  useEffect(()=>{ref.current&&ref.current.focus();const k=e=>{if(e.key==="Escape")cerrar()};document.addEventListener("keydown",k);document.body.style.overflow="hidden";return()=>{document.removeEventListener("keydown",k);document.body.style.overflow=""}},[]);
  const n=norm(q.trim());
  useEffect(()=>{if(n.length<3){setOtros([]);return}let v=true;const t=setTimeout(async()=>{try{const{data}=await supabase.from("consumos_personales").select(c.COLS).ilike("description",`%${q.trim().replace(/[%_]/g,"")}%`).order("date_created",{ascending:false}).limit(60);if(v)setOtros((data||[]).map(r=>aMovimiento(r,c.dr)).filter(m=>!m.dia.startsWith(c.pk)&&!m.ingreso))}catch(e){}},300);return()=>{v=false;clearTimeout(t)}},[n]);
  const va=(a,b)=>{cerrar();ir(a,b)};
  const sec=n?SECCIONES.filter(([t,,,s])=>norm(t+" "+s).includes(n)):SECCIONES;
  const mv=n.length>1?c.movs.filter(m=>norm(`${m.nombre} ${m.desc} ${m.nota} ${Math.round(m.monto)}`).includes(n)):[];
  const eg=n.length>1?c.data.expenses.filter(e=>norm(e.description).includes(n)):[];const no=n.length>1?(c.data.notes||[]).filter(x=>norm(x.title+" "+x.content).includes(n)):[];
  const nada=n&&!sec.length&&!mv.length&&!eg.length&&!no.length&&!otros.length;
  return<div className="m-busca" role="dialog" aria-modal="true" aria-label="Buscar"><header><div className="m-buscar">{J.buscar({})}<input ref={ref} type="search" value={q} placeholder="Buscar en toda la app" onChange={e=>setQ(e.target.value)}/></div><button onClick={cerrar}>Cerrar</button></header><div className="m-busca-c">
    {sec.length>0&&<Grupo titulo={n?"Secciones":"Ir a"}>{sec.map(([t,a,b])=><Fila key={t} titulo={t} onClick={()=>va(a,b)}/>)}</Grupo>}
    {eg.length>0&&<Grupo titulo="Egresos fijos">{eg.map(e=><Fila key={e.id} titulo={partir(e.description)[0]} monto={e.amount?pesos(e.amount):null} onClick={()=>va("pagos","egresos")}/>)}</Grupo>}
    {mv.length>0&&<Grupo titulo={`En ${MONTHS[c.month].toLowerCase()}, ${pesos(mv.filter(m=>m.asignacion==="pareja").reduce((s,m)=>s+m.monto,0))}`}>{mv.slice(0,40).map(m=><FilaMov key={m.id} m={{...m,hora:`${ddmm(m.dia)}${m.hora?" "+m.hora:""}`}} abrir={()=>abrir(m)}/>)}</Grupo>}
    {otros.length>0&&<Grupo titulo="Otros meses">{otros.map(m=><FilaMov key={m.id} m={{...m,hora:fmtFecha(m.dia)}} abrir={()=>abrir(m)}/>)}</Grupo>}
    {no.length>0&&<Grupo titulo="Anotaciones">{no.map(x=><Fila key={x.id} titulo={x.title||"Sin título"} onClick={()=>va("mas","notas")}/>)}</Grupo>}
    {nada&&<Vacio>No encontré nada con “{q}”.</Vacio>}
  </div></div>;
}
function HojaMes({c,cerrar}){
  const[a,setA]=useState(c.year);
  return<Hoja titulo="Elegí el mes" cerrar={cerrar}><div className="m-anio"><button aria-label="Año anterior" onClick={()=>setA(a-1)}>{J.atras({})}</button><b>{a}</b><button aria-label="Año siguiente" onClick={()=>setA(a+1)}>{J.sig({})}</button></div><div className="m-meses">{MONTHS.map((m,i)=>{const k=`${a}-${String(i+1).padStart(2,"0")}`;return<button key={m} className={`${k===c.pk?"on":""} ${c.allData[k]?"":"vacio"}`} onClick={()=>{c.setMonth(i);c.setYear(a);cerrar()}}>{m}</button>})}</div><p className="m-nota">Los meses en gris todavía no tienen datos.</p></Hoja>;
}

/* ---------- Armazón ---------- */
const TABS=[["inicio","Inicio"],["movimientos","Movimientos"],["pagos","Pagos"],["cuentas","Cuentas"],["mas","Más"]];
const TITULOS={egresos:"Egresos fijos",tarjetas:"Resúmenes",consumos:"Consumo por tarjeta",limpieza:"Limpieza",viandas:"Viandas",servicios:"Servicios y peajes",efectivo:"Efectivo no registrado",ingresos:"Ingresos",ahorros:"Ahorros",saldos:"Saldos disponibles",dolar:"Dólar de referencia",reintegros:"Reintegros a cobrar","mensualidad-eve":"Mensualidad de Eve","mensualidad-lauti":"Mensualidad de Lauti",notas:"Anotaciones",archivos:"Archivos del mes",ajustes:"Respaldo y calendario"};
export function Movil({c}){
  const r=useRuta();const[f,setF]=useState(FILTRO0);const[mov,setMov]=useState(null);const[busca,setBusca]=useState(false);const[mes,setMes]=useState(false);
  const filtrar=useCallback(x=>{setF({...FILTRO0,...x});ir("movimientos")},[]);
  const mover=d=>{const n=new Date(c.year,c.month+d,1);c.setMonth(n.getMonth());c.setYear(n.getFullYear())};
  const tab=TABS.some(t=>t[0]===r.tab)?r.tab:"inicio";const alertas=porPagar(c).filter(x=>x.tono==="rojo").length;
  const legado=k=><div className="m-legado">{c.renderSection(k)}</div>;
  const SUB={egresos:()=><Egresos c={c}/>,tarjetas:()=><Resumenes c={c}/>,consumos:()=><Consumos c={c} filtrar={filtrar}/>,limpieza:()=><Limpieza c={c}/>,viandas:()=><Viandas c={c}/>,servicios:()=><Servicios c={c}/>,efectivo:()=>legado("cashBudget"),ingresos:()=><Ingresos c={c}/>,ahorros:()=><CuentasLista c={c} clave="ahorros"/>,saldos:()=><CuentasLista c={c} clave="saldos"/>,dolar:()=>legado("dollarRate"),reintegros:()=><Reintegros c={c}/>,"mensualidad-eve":()=><Mensualidad c={c} k="allowanceEvelyn"/>,"mensualidad-lauti":()=><Mensualidad c={c} k="allowanceLautaro"/>,notas:()=><Notas c={c}/>,archivos:()=>legado("files"),ajustes:()=><div className="m-legado">{c.respaldo}</div>};
  const sub=r.sub&&SUB[r.sub]?r.sub:null;
  return<div className="m-app">
    <header className={`m-cab ${tab==="inicio"&&!sub&&!c.isNew?"hero":""}`}>
      {sub?<div className="m-cab-f"><button className="ic" aria-label="Volver" onClick={()=>window.history.length>1?window.history.back():ir(tab)}>{J.atras({})}</button><h1>{TITULOS[sub]}</h1><span className="mini">{MONTHS[c.month]}</span></div>
      :<div className="m-cab-f"><button className="ic" aria-label="Mes anterior" onClick={()=>mover(-1)}>{J.atras({})}</button><button className="mes" onClick={()=>setMes(true)}>{MONTHS[c.month]} <span>{c.year}</span></button><button className="ic" aria-label="Mes siguiente" onClick={()=>mover(1)}>{J.sig({})}</button><span className="esp"/>{c.syncStatus!=="synced"&&<SyncBadge status={c.syncStatus}/>}<button className="ic" aria-label="Buscar" onClick={()=>setBusca(true)}>{J.buscar({})}</button></div>}
    </header>
    <main className="m-main">
      {c.isNew?<section className="m-nuevo"><Frasco pct={0}/><h2>{MONTHS[c.month]} {c.year} todavía no existe</h2><p>Al crearlo se copian los ingresos, egresos y tarjetas que se repiten, con los montos en cero.</p><button className="m-btn lleno" onClick={()=>c.update(d=>d)}>Crear {MONTHS[c.month].toLowerCase()}</button></section>
      :sub?SUB[sub]():tab==="movimientos"?<Movimientos c={c} f={f} setF={setF} abrir={setMov}/>:tab==="pagos"?<Pagos c={c}/>:tab==="cuentas"?<Cuentas c={c}/>:tab==="mas"?<Mas c={c}/>:<Inicio c={c} filtrar={filtrar}/>}
    </main>
    <nav className="m-tabs" aria-label="Secciones">{TABS.map(([k,l])=><button key={k} className={tab===k?"on":""} aria-current={tab===k?"page":undefined} onClick={()=>{if(tab===k&&!sub)window.scrollTo({top:0,behavior:"smooth"});ir(k)}}><span className="ico">{J[k==="movimientos"?"movs":k]({})}{k==="movimientos"&&c.M.pendientes.length>0&&<b>{c.M.pendientes.length}</b>}{k==="pagos"&&alertas>0&&<b className="rojo">{alertas}</b>}</span>{l}</button>)}</nav>
    {busca&&<Buscador c={c} cerrar={()=>setBusca(false)} abrir={m=>setMov(m)}/>}
    {mov&&<HojaMov c={c} m={mov} cerrar={()=>setMov(null)}/>}
    {mes&&<HojaMes c={c} cerrar={()=>setMes(false)}/>}
    <div role="status">{c.aviso&&<div className="m-aviso on">{c.aviso}</div>}</div>
  </div>;
}
