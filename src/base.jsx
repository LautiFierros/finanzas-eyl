
import React,{useState,useEffect,useCallback,useMemo,useRef}from"react";
import Sortable from"sortablejs";
import{supabase,BUCKET,TABLE_NAME}from"./supabase.js";


const I={
  piggyBank:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2"/><path d="M2 9v1c0 1.1.9 2 2 2h1"/><path d="M16 11h.01"/></svg>,
  dollarSign:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>,
  trendUp:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>,
  trendDown:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/></svg>,
  creditCard:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>,
  download:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>,
  upload:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>,
  plus:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>,
  trash:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>,
  chevDown:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><polyline points="6 9 12 15 18 9"/></svg>,
  chevUp:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><polyline points="18 15 12 9 6 15"/></svg>,
  users:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
  wallet:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>,
  check:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>,
  xCircle:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>,
  refresh:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>,
  arrows:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><polyline points="8 3 4 7 8 11"/><line x1="4" y1="7" x2="20" y2="7"/><polyline points="16 21 20 17 16 13"/><line x1="20" y1="17" x2="4" y2="17"/></svg>,
  pin:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>,
  pinOff:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><line x1="2" y1="2" x2="22" y2="22"/><line x1="12" y1="17" x2="12" y2="22"/><path d="M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h12"/><path d="M15 9.34V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0-1.4.6"/></svg>,
  spray:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M3 3h.01M7 5h.01M11 7h.01M3 7h.01M7 9h.01M3 11h.01"/><rect x="15" y="5" width="4" height="4" rx="1"/><path d="M15 13v6a2 2 0 0 0 2 2 2 2 0 0 0 2-2v-6M15 13h4"/></svg>,
  note:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M14 3v4a2 2 0 0 0 2 2h4"/></svg>,
  cloud:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>,
  cloudOff:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="m2 2 20 20"/><path d="M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193"/><path d="M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07"/></svg>,
  grip:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" stroke="none" {...p}><circle cx="9" cy="5" r="1.5"/><circle cx="15" cy="5" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="15" cy="19" r="1.5"/></svg>,
  extLink:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>,
  dots:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" stroke="none" {...p}><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>,
  zap:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>,
  file:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>,
  banknote:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/></svg>,
  vault:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="12" cy="12" r="4"/><path d="M12 8v8M8 12h8"/></svg>,
  x:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
  image:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/></svg>,
  utensils:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>,
  camera:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>,
  logout:(p)=><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>,
};

const uid=()=>crypto.randomUUID?crypto.randomUUID():Math.random().toString(36).slice(2);
const fmt=(n)=>new Intl.NumberFormat("es-AR",{minimumFractionDigits:2,maximumFractionDigits:2}).format(n||0);
const fmtUSD=(n)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:2}).format(n||0);
const fmtARS=(n)=>`$ ${fmt(n)}`;
const toNum=(v)=>{const n=parseFloat(String(v).replace(/,/g,"."));return isNaN(n)?0:n};
const parseAR=(v)=>{const s=String(v).replace(/\./g,"").replace(/,/g,".").replace(/[^0-9.\-]/g,"");const n=parseFloat(s);return isNaN(n)?0:n};
const fmtInput=(n)=>new Intl.NumberFormat("es-AR",{maximumFractionDigits:2}).format(n||0);
const formatLive=(str)=>{let s=String(str).replace(/[^0-9,]/g,"");const i=s.indexOf(",");const intp=(i>=0?s.slice(0,i):s).replace(/,/g,"");const dec=i>=0?s.slice(i+1).replace(/,/g,"").slice(0,2):null;const intFmt=intp===""?"":Number(intp).toLocaleString("es-AR",{maximumFractionDigits:0});if(dec!==null)return (intFmt||"0")+","+dec;return intFmt;};
const reorder=(arr,from,to)=>{const r=[...arr];const[m]=r.splice(from,1);r.splice(to,0,m);return r};
const gcalDueUrl=(card,authuser,src)=>{if(!card.dueDate)return"#";const s=card.dueDate.replaceAll("-","");const e=new Date(card.dueDate+"T00:00:00");e.setDate(e.getDate()+1);const es=`${e.getFullYear()}${String(e.getMonth()+1).padStart(2,"0")}${String(e.getDate()).padStart(2,"0")}`;const p=new URLSearchParams({action:"TEMPLATE",text:`💳 Vence ${card.name||"tarjeta"}`,dates:`${s}/${es}`,details:`Total resumen: $ ${fmt(card.totalResumen||0)}`});if(src&&String(src).trim())p.set("src",String(src).trim());const raw=(authuser==null||authuser==="")?"0":String(authuser).trim();if(/^\d+$/.test(raw)){return`https://calendar.google.com/calendar/u/${raw}/render?${p.toString()}`;}p.set("authuser",raw);return`https://calendar.google.com/calendar/render?${p.toString()}`};

// Copia al portapapeles una imagen del elemento (para mandar por WhatsApp). Si el navegador no deja, la descarga.
const copyShot=async(elId,fileName)=>{
  const el=document.getElementById(elId);if(!el){alert("No se pudo generar la imagen");return false}
  const{default:html2canvas}=await import("html2canvas");const canvas=await html2canvas(el,{backgroundColor:"#ffffff",scale:2,useCORS:true});
  const blob=await new Promise(r=>canvas.toBlob(r,"image/png"));
  try{
    if(!navigator.clipboard||!window.ClipboardItem)throw new Error("sin clipboard");
    await navigator.clipboard.write([new ClipboardItem({"image/png":blob})]);
    return true;
  }catch(e){
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=fileName||"detalle.png";a.click();URL.revokeObjectURL(a.href);
    alert("Tu navegador no permite copiar imágenes: se descargó el archivo para que lo adjuntes.");
    return false;
  }
};
// Fecha local (Argentina) en YYYY-MM-DD. OJO: toISOString() da la fecha UTC y después de las 21hs ya es "mañana".
const hoyLocal=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};
const ymd=(d)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
// Lunes de las semanas que pertenecen al mes: una semana (lun-vie) es del mes en que cae su viernes.
const lunesDelMes=(year,month)=>{const out=[];const d=new Date(year,month,1);while(d.getDay()!==5)d.setDate(d.getDate()+1);while(d.getMonth()===month){const l=new Date(d);l.setDate(l.getDate()-4);out.push(ymd(l));d.setDate(d.getDate()+7)}return out};
const ddmm=(f)=>f?String(f).slice(0,10).split("-").reverse().slice(0,2).join("/"):"—";
const semLbl=(w)=>w.desde?`Semana del ${ddmm(w.desde)}`:(w.label||"Semana");
const fmtFecha=(f)=>f?String(f).slice(0,10).split("-").reverse().join("/"):"—";

const MONTHS=["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const LOCAL_KEY="gestion_financiera_ev_lau_cache";
const DEFAULT_SECTIONS=["dollarRate","incomes","expenses","cashBudget","cards","consumosDashboard","asignacion","consumosTiempoReal","serviciosPeajes","reimbursements","allowanceEvelyn","allowanceLautaro","cleaning","viandas","savings","bankBalances","notes","files"];
const DEFAULT_TARJETAS_RT=()=>[
  {id:uid(),nombre:"Visa Galicia (monotributo)",last4:"",limite:0,manuales:[],manualUSD:0},
  {id:uid(),nombre:"Mastercard Galicia Platinum",last4:"",limite:0,manuales:[],manualUSD:0},
  {id:uid(),nombre:"Visa Galicia 3110",last4:"",limite:0,manuales:[],manualUSD:0},
  {id:uid(),nombre:"Mastercard Galicia Internacional",last4:"",limite:0,manuales:[],manualUSD:0},
  {id:uid(),nombre:"Mercado Pago (tarjeta virtual)",last4:"",limite:0,manuales:[],manualUSD:0},
  {id:uid(),nombre:"BBVA Visa Gold (Eve)",last4:"",limite:0,manuales:[],manualUSD:0},
  {id:uid(),nombre:"BBVA Mastercard (Lauti)",last4:"",limite:0,manuales:[],manualUSD:0},
];

const emptyPeriod=()=>({
  dollarRate:0,
  sectionOrder:[...DEFAULT_SECTIONS],
  incomes:[
    {id:uid(),person:"Evelyn",description:"",amount:0,persist:true},
    {id:uid(),person:"Lautaro",description:"",amount:0,persist:true},
  ],
  expenses:[{id:uid(),description:"",amount:0,counted:true,persist:true,link:"",receiptNumber:"",paymentStatus:0}],
  cards:[{id:uid(),name:"Tarjeta 1",totalResumen:0,paid:false,persist:true,deductions:[{id:uid(),responsible:"",amount:0,persist:true}]}],
  allowanceEvelyn:{total:0,deductions:[{id:uid(),description:"",amount:0}]},
  allowanceLautaro:{total:0,deductions:[{id:uid(),description:"",amount:0}]},
  cleaning:{agreement:"",weeks:[
    {id:uid(),label:"Semana 1",pay:0,transport:0,persist:true},{id:uid(),label:"Semana 2",pay:0,transport:0,persist:true},
    {id:uid(),label:"Semana 3",pay:0,transport:0,persist:true},{id:uid(),label:"Semana 4",pay:0,transport:0,persist:true},
  ]},
  viandas:{precioUnit:0,nota:"",entregas:[]},
  savings:{accounts:[{id:uid(),name:"",amountARS:0,amountUSD:0,persist:true}]},
  cashBudget:{amountARS:0,note:""},
  reimbursements:[],
  bankBalances:[],
  notes:[{id:uid(),title:"",content:"",persist:true}],
  files:[],
  consumosTiempoReal:{tarjetas:DEFAULT_TARJETAS_RT()},
});

const templateFromPeriod=(src,pk)=>{
  if(!src)return emptyPeriod();
  return{
    dollarRate:0,
    sectionOrder:src.sectionOrder||[...DEFAULT_SECTIONS],
    incomes:src.incomes.filter(i=>i.persist!==false).map(i=>({...i,id:uid(),amount:0})),
    expenses:src.expenses.filter(e=>e.persist!==false).map(e=>({...e,id:uid(),amount:0,link:e.link||"",receiptNumber:"",paymentStatus:0})),
    cards:src.cards.filter(c=>c.persist!==false).map(c=>({...c,id:uid(),totalResumen:0,paid:false,paidAt:null,commissionStatus:"pending",commissionBonified:false,commissionBonusARS:0,commissionBonifiedAt:null,dueDate:"",files:[],deductions:c.deductions.filter(d=>d.persist!==false).map(d=>({...d,id:uid(),amount:0}))})),
    allowanceEvelyn:{total:0,deductions:(src.allowanceEvelyn?.deductions||[]).map(d=>({...d,id:uid(),amount:0}))},
    allowanceLautaro:{total:0,deductions:(src.allowanceLautaro?.deductions||[]).map(d=>({...d,id:uid(),amount:0}))},
    cleaning:{agreement:src.cleaning?.agreement||"",weeks:(src.cleaning?.weeks||[]).filter(w=>w.persist!==false).map(w=>({...w,id:uid(),paid:false}))},
    viandas:(()=>{const prev=(src.viandas?.entregas||[]);const u=prev.length?(prev[prev.length-1].unidades||0):0;const [yy,mm]=(pk||"").split("-").map(Number);const lunes=pk?lunesDelMes(yy,mm-1):[];return{precioUnit:src.viandas?.precioUnit||0,nota:src.viandas?.nota||"",pagos:[],entregas:lunes.length?lunes.map(l=>({id:uid(),desde:l,unidades:u,paid:false,paidAt:null,fecha:"",pagoId:null,persist:true})):prev.filter(w=>w.persist!==false).map(w=>({...w,id:uid(),paid:false,paidAt:null,fecha:"",pagoId:null}))}})(),
    savings:{accounts:(src.savings?.accounts||[]).filter(a=>a.persist!==false).map(a=>({...a,id:uid()}))},
    cashBudget:{amountARS:0,note:src.cashBudget?.note||""},
    reimbursements:(src.reimbursements||[]).filter(r=>r.persist).map(r=>({...r,id:uid(),amount:0,status:"pending",receivedAt:null})),
    bankBalances:(src.bankBalances||[]).filter(b=>b.persist!==false).map(b=>({...b,id:uid(),amountARS:0,amountUSD:0})),
    notes:(src.notes||[]).filter(n=>n.persist!==false).map(n=>({...n,id:uid(),content:n.persist!==false?n.content:""})),
    files:[],
    consumosTiempoReal:{tarjetas:(src.consumosTiempoReal?.tarjetas&&src.consumosTiempoReal.tarjetas.length?src.consumosTiempoReal.tarjetas:DEFAULT_TARJETAS_RT()).map(t=>({...t,id:uid(),manuales:[],manualUSD:0}))},
  };
};

const findSource=(all,key)=>{const ks=Object.keys(all).sort();if(!ks.length)return null;const b=ks.filter(k=>k<key);return b.length?all[b[b.length-1]]:all[ks[ks.length-1]]};

function useSupabaseState(){
  const[allData,setRaw]=useState(()=>{try{const r=localStorage.getItem(LOCAL_KEY);return r?JSON.parse(r):{}}catch(e){return{}}});
  const[syncStatus,setSS]=useState("connecting");
  const skip=useRef({});const timers=useRef({});const lastEdit=useRef({});
  const setAllData=useCallback(fn=>{setRaw(prev=>{const next=typeof fn==="function"?fn(prev):fn;try{localStorage.setItem(LOCAL_KEY,JSON.stringify(next))}catch(e){}return next})},[]);
  useEffect(()=>{let c=false;(async()=>{try{const{data,error}=await supabase.from(TABLE_NAME).select("id,data");if(error)throw error;if(c)return;if(data&&data.length>0){const m={};data.forEach(r=>{m[r.id]=r.data});setAllData(m)}setSS("synced")}catch(e){if(!c)setSS("offline")}})();return()=>{c=true}},[]);
  useEffect(()=>{const ch=supabase.channel("p-rt").on("postgres_changes",{event:"*",schema:"public",table:TABLE_NAME},p=>{const k=p.new?.id||p.old?.id;if(!k)return;if(skip.current[k]){delete skip.current[k];return}if(p.eventType==="DELETE"){setAllData(prev=>{const n={...prev};delete n[k];return n})}else{if(lastEdit.current[k]&&(Date.now()-lastEdit.current[k])<2500)return;setAllData(prev=>({...prev,[k]:p.new.data}))}setSS("synced")}).subscribe(s=>{if(s==="SUBSCRIBED")setSS("synced");if(s==="CHANNEL_ERROR")setSS("error")});return()=>{supabase.removeChannel(ch)}},[]);
  const pend=useRef({});
  const guardar=useCallback(async pk=>{const pd=pend.current[pk];if(!pd)return;delete pend.current[pk];clearTimeout(timers.current[pk]);try{skip.current[pk]=true;const{error}=await supabase.from(TABLE_NAME).upsert({id:pk,data:pd,updated_at:new Date().toISOString()},{onConflict:"id"});if(error)throw error;setSS("synced")}catch(e){delete skip.current[pk];if(!pend.current[pk])pend.current[pk]=pd;setSS("offline")}},[]);
  const writePeriod=useCallback((pk,pd)=>{lastEdit.current[pk]=Date.now();pend.current[pk]=pd;clearTimeout(timers.current[pk]);timers.current[pk]=setTimeout(()=>guardar(pk),500)},[guardar]);
  // Al minimizar se guarda lo pendiente en el acto; al volver se trae lo que haya cambiado (una pestaña vieja no pisa datos nuevos).
  useEffect(()=>{const f=async()=>{
    const ks=Object.keys(pend.current);
    if(document.visibilityState==="hidden"){ks.forEach(guardar);return}
    await Promise.all(ks.map(guardar));
    try{const{data,error}=await supabase.from(TABLE_NAME).select("id,data");if(error)throw error;setAllData(prev=>{const m={...prev};(data||[]).forEach(r=>{if(!pend.current[r.id])m[r.id]=r.data});return m});setSS("synced")}catch(e){setSS("offline")}
  };document.addEventListener("visibilitychange",f);return()=>document.removeEventListener("visibilitychange",f)},[guardar]);
  return[allData,setAllData,writePeriod,syncStatus];
}

function useSortable(ref,deps,onReorder,handle=".grip"){
  useEffect(()=>{if(!ref.current)return;const s=new Sortable(ref.current,{handle,animation:150,ghostClass:"sortable-ghost",onEnd(evt){if(evt.oldIndex===evt.newIndex)return;const{from,item,oldIndex}=evt;from.removeChild(item);from.insertBefore(item,from.children[oldIndex]||null);onReorder(evt.oldIndex,evt.newIndex)}});return()=>s.destroy()},[deps]);
}

const Card=({children,className="",style})=><div style={style} className={`bg-white rounded-xl shadow-sm border border-slate-200 p-4 sm:p-5 ${className}`}>{children}</div>;
const ST=({icon:Fn,title,sub})=>{return <div className="flex items-center gap-2 mb-3"><div className="p-1.5 bg-blue-50 rounded-lg">{Fn({className:"w-4 h-4 text-blue-600"})}</div><div><h3 className="text-slate-800" style={{fontSize:"15px",fontWeight:600,letterSpacing:"-.01em"}}>{title}</h3>{sub&&<p className="text-xs text-slate-400">{sub}</p>}</div></div>;};
const NI=({value,onChange,prefix="$",className="",placeholder="0.00"})=>{const ref=useRef(null);const caret=useRef(null);const[foc,setFoc]=useState(false);const[raw,setRaw]=useState("");useEffect(()=>{if(foc&&caret.current!=null&&ref.current){ref.current.setSelectionRange(caret.current,caret.current);caret.current=null;}});const disp=foc?raw:(value===0?"":fmtInput(value));const onCh=(e)=>{const el=e.target;const before=el.value.slice(0,el.selectionStart).replace(/[^0-9]/g,"").length;const f=formatLive(el.value);let p=0,c=0;while(p<f.length&&c<before){if(f[p]>="0"&&f[p]<="9")c++;p++;}caret.current=p;setRaw(f);onChange(parseAR(el.value));};return <div className={`relative ${className}`}>{prefix&&<span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">{prefix}</span>}<input ref={ref} type="text" inputMode="decimal" placeholder={placeholder} className={`w-full rounded-lg border border-slate-200 bg-slate-50 py-2 text-right text-sm focus:border-blue-400 focus:ring-1 focus:ring-blue-200 outline-none transition ${prefix?"pl-7 pr-3":"px-3"}`} value={disp} onFocus={()=>{setFoc(true);setRaw(value===0?"":fmtInput(value));}} onBlur={()=>setFoc(false)} onChange={onCh}/></div>;};
const TI=({value,onChange,placeholder="",className="",style})=><input type="text" placeholder={placeholder} style={style} className={`w-full rounded-lg border border-slate-200 bg-slate-50 py-2 px-3 text-sm focus:border-blue-400 focus:ring-1 focus:ring-blue-200 outline-none transition ${className}`} value={value} onChange={e=>onChange(e.target.value)}/>;
const TA=({value,onChange,placeholder="",className="",bg="bg-slate-50"})=>{const ref=useRef(null);const fit=()=>{const el=ref.current;if(!el)return;el.style.height="auto";el.style.height=(el.scrollHeight+2)+"px";};useEffect(()=>{fit()},[value]);return <textarea ref={ref} rows={1} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)} onInput={fit} style={{resize:"none",overflow:"hidden",minHeight:"40px"}} className={`w-full rounded-lg border border-slate-200 ${bg} py-2 px-3 text-sm focus:border-blue-400 focus:ring-1 focus:ring-blue-200 outline-none transition ${className}`}/>;};
const Badge=({children,color="blue"})=>{const c={blue:"bg-blue-50 text-blue-700",green:"bg-emerald-50 text-emerald-700",red:"bg-red-50 text-red-700",amber:"bg-amber-50 text-amber-700",slate:"bg-slate-100 text-slate-600"};return<span className={`text-xs font-medium px-2 py-0.5 rounded-full ${c[color]}`}>{children}</span>};
const PT=({value,onChange})=><button className={`p-1 rounded-md transition shrink-0 ${value!==false?"text-blue-500 hover:bg-blue-50":"text-slate-300 hover:bg-slate-100"}`} title={value!==false?"Fijo":"Temporal"} onClick={onChange}>{value!==false?I.pin({className:"w-3.5 h-3.5"}):I.pinOff({className:"w-3.5 h-3.5"})}</button>;
const Grip=({section})=><div className={`grip${section?" section-grip":""} p-0.5 text-slate-300 hover:text-slate-500 shrink-0`}>{I.grip({className:"w-4 h-4"})}</div>;
const PayStatus=({status,onChange})=>{const cfg=[{cls:"text-slate-300 border-slate-200",icon:null,label:"Pendiente"},{cls:"text-emerald-500 border-emerald-300 bg-emerald-50",icon:I.check,label:"Pagado"},{cls:"text-blue-500 border-blue-300 bg-blue-50",icon:I.zap,label:"Débito auto."}];const c=cfg[status]||cfg[0];return<button className={`p-1.5 rounded-lg border transition shrink-0 ${c.cls}`} title={c.label} onClick={onChange}>{c.icon?c.icon({className:"w-4 h-4"}):<div className="w-4 h-4 rounded-full border-2 border-slate-300"/>}</button>};
const SyncBadge=({status})=>{const c={connecting:{color:"text-amber-500",bg:"bg-amber-500",l:"Conectando..."},synced:{color:"text-emerald-500",bg:"bg-emerald-500",l:"Sincronizado"},offline:{color:"text-slate-400",bg:"bg-slate-400",l:"Offline"},error:{color:"text-red-500",bg:"bg-red-500",l:"Error"}}[status]||{color:"text-slate-400",bg:"bg-slate-400",l:"?"};return<div className={`flex items-center gap-1.5 text-xs ${c.color}`} title={c.l}><div className="relative">{(status==="synced"||status==="connecting"?I.cloud:I.cloudOff)({className:"w-4 h-4"})}<div className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ${c.bg} ${status==="connecting"?"pulse-dot":""}`}/></div><span className="hidden sm:inline font-medium">{c.l}</span></div>};


export{supabase,BUCKET,TABLE_NAME,I,uid,fmt,fmtUSD,fmtARS,toNum,parseAR,fmtInput,formatLive,reorder,gcalDueUrl,copyShot,hoyLocal,ymd,lunesDelMes,ddmm,semLbl,fmtFecha,MONTHS,LOCAL_KEY,DEFAULT_SECTIONS,DEFAULT_TARJETAS_RT,emptyPeriod,templateFromPeriod,findSource,useSupabaseState,useSortable,Card,ST,NI,TI,TA,Badge,PT,Grip,PayStatus,SyncBadge};
