// Cálculo único del mes. Lo usan la app (celular y escritorio) y la función "resumen-mes" de Supabase,
// que es de donde leen el bot de Telegram y el informe semanal. No hay otra cuenta en ningún otro lado.
// Si cambia algo acá: subir VERSION, publicar la app y volver a subir este mismo archivo a "resumen-mes".
export const VERSION="2026-12-27.2";

export const CATEGORIAS={fijo_esencial:"Fijo esencial",super_hogar:"Súper y hogar",variable_evitable:"Delivery y salidas",auto_transporte:"Auto y transporte",salud:"Salud",mascotas:"Mascotas",suscripciones:"Suscripciones",hormiga:"Hormiga",educacion:"Educación",deporte:"Deporte",vacaciones:"Vacaciones",puntual:"Puntual",negocio:"Negocio"};
export const CUENTAS={personal_pay:"Personal Pay",naranja_x:"NX"};
export const TOPE_BBVA=100000;

const TZ="America/Argentina/Buenos_Aires";
const fDia=new Intl.DateTimeFormat("en-CA",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit"});
const fHora=new Intl.DateTimeFormat("es-AR",{timeZone:TZ,hour:"2-digit",minute:"2-digit",hour12:false});

const MARCAS={ypf:"YPF",vea:"Vea",nq:"NQ",srl:"SRL",sa:"SA",ml:"ML",arq:"ARQ",qr:"QR",bbva:"BBVA",gnc:"GNC"};
const CHICAS=new Set(["de","del","la","las","los","el","y","a","con","para","por","en","by"]);
const titulo=t=>t.toLowerCase().replace(/(^|[\s.\-/(])(\p{L}+)/gu,(m,a,b)=>a+(MARCAS[b]||(a&&CHICAS.has(b)?b:b[0].toUpperCase()+b.slice(1))));
// "MERPAGO*SUPERFARE1" → "Superfare1" · "PEDIDOSYA*SUSHI PO" → "PedidosYa Sushi Po"
export const nombreLindo=d=>{
  let t=String(d||"").trim();if(!t)return"(sin descripción)";
  if(/^Reintegro BBVA/i.test(t))return"Reintegro de "+nombreLindo(t.replace(/^Reintegro BBVA\s*·\s*/i,""));
  if(t!==t.toUpperCase()&&!/\*/.test(t))return t;
  t=t.replace(/^(MERPAGO|PVS|3SM|RSI|PANDAPA|DLO|PAYU\*AR|MP)\*/i,"").replace(/^WWW\./i,"").replace(/^PEDIDOSYA\s*\*?\s*/i,"PedidosYa ").replace(/\*+/g," ").replace(/\s+/g," ").trim();
  return titulo(t).replace(/^Pedidosya/i,"PedidosYa");
};

export const titularDe=r=>{
  const h=String(r.card_holder||""),l=String(r.card_last4||"").trim();
  if(r.source==="personal_pay")return"Lauti";
  if(r.source==="naranja_x")return"Eve";
  if(/EVELYN/i.test(h))return"Eve";
  if(/LAUTARO/i.test(h))return"Lauti";
  if(l==="2177"||l==="0061"||l==="5780")return"Eve";
  if(["0962","2958","8467","3110","7407","4575","ARQ"].includes(l))return"Lauti";
  if(r.source==="reintegro_companion"||r.source==="mercado_pago")return"Eve";
  return"Sin titular";
};

// Fila cruda de consumos_personales → movimiento listo para mostrar
export const aMovimiento=(r,tc)=>{
  const reint=String(r.source||"").startsWith("reintegro");
  const cuenta=CUENTAS[r.source]||null;
  const usd=r.currency_id==="USD"?Number(r.amount||0):null;
  const soloFecha=r.source.startsWith("captura")||!!cuenta||(r.source_id||"").startsWith("manual");
  const f=new Date(r.date_created);
  const inst=r.inst?Number(r.inst):null;
  return{
    id:r.id,sourceId:r.source_id,source:r.source,fecha:r.date_created,dia:fDia.format(f),hora:soloFecha?"":fHora.format(f),
    desc:r.description||"(sin descripción)",nombre:nombreLindo(r.description),
    // En cuotas cuenta solo la primera: las otras llegan con el resumen, un mes cada una.
    monto:(usd!=null?usd*(tc||0):Number(r.amount||0))/(inst>1?inst:1),usd,sinTC:usd!=null&&!tc,
    medio:reint?"reintegro":cuenta?"cuenta":"tarjeta",cuenta,
    l4:String(reint?(r.rl4||r.card_last4||""):(r.card_last4||"")).trim(),
    titular:titularDe(r),categoria:r.categoria||"",asignacion:r.asignacion||"pendiente",motivo:r.motivo||"",contraparte:r.contraparte||"",
    nota:r.nota||"",tipo:r.tipo||"",ingreso:r.dir==="ingreso",cuota:inst>1?`1 de ${inst}`:"",aprobado:(r.status||"approved")==="approved",
  };
};

const suma=(a,f)=>a.reduce((s,x)=>s+(Number(f(x))||0),0);

export function calcularMes({data,movs,cuotas,pk,hoy}){
  const pareja=movs.filter(m=>m.asignacion==="pareja"&&m.aprobado);
  const conTarjeta=pareja.filter(m=>m.medio==="tarjeta");
  const cuentas=pareja.filter(m=>m.medio==="cuenta");
  const reintegros=pareja.filter(m=>m.medio==="reintegro");
  const lista=(data.consumosTiempoReal&&data.consumosTiempoReal.tarjetas)||[];
  const conocidas=new Set(lista.map(t=>(t.last4||"").trim()).filter(Boolean));

  const tarjetas=lista.map(t=>{
    const l4=(t.last4||"").trim();
    const autos=l4?conTarjeta.filter(m=>m.l4===l4):[];
    const manuales=t.manuales||[];
    const cuotasMes=l4?cuotas.filter(c=>c.last4===l4):[];
    const totAutos=suma(autos,m=>m.monto),totManual=suma(manuales,m=>m.monto),totCuotas=suma(cuotasMes,c=>c.monto);
    const devuelto=l4?-suma(reintegros.filter(m=>m.l4===l4),m=>m.monto):0;
    const total=totAutos+totManual+totCuotas;
    return{...t,l4,autos,manuales,cuotasMes,totAutos,totManual,totCuotas,devuelto,total,limite:t.limite||0};
  });
  // Lo que no coincide con ninguna tarjeta cargada también suma: antes quedaba afuera del total sin avisar.
  const sinTarjeta=conTarjeta.filter(m=>!m.l4||!conocidas.has(m.l4));
  const cuotasSueltas=cuotas.filter(c=>!conocidas.has(c.last4));
  const totSinTarjeta=suma(sinTarjeta,m=>m.monto)+suma(cuotasSueltas,c=>c.monto);
  const totCuotas=suma(tarjetas,t=>t.totCuotas)+suma(cuotasSueltas,c=>c.monto);
  const totTarjetas=suma(tarjetas,t=>t.total)+totSinTarjeta;
  const totReintegros=-suma(reintegros,m=>m.monto);
  const totCuentas=suma(cuentas,m=>m.monto);

  const egresos=data.expenses||[];
  const totFijos=suma(egresos.filter(e=>e.counted),e=>e.amount);
  const semanas=(data.cleaning&&data.cleaning.weeks)||[];
  const totLimpieza=suma(semanas,w=>(w.pay||0)+(w.transport||0));
  const limpiezaPend=suma(semanas.filter(w=>!w.paid),w=>(w.pay||0)+(w.transport||0));
  const vi=data.viandas||{};const precio=vi.precioUnit||0;
  const pagos=Object.fromEntries((vi.pagos||[]).map(p=>[p.id,p]));
  // Una semana ya pagada vale lo que se pagó, no el precio nuevo.
  const costoVianda=w=>(w.unidades||0)*((w.paid&&pagos[w.pagoId]&&pagos[w.pagoId].precioUnit)||precio);
  const entregas=vi.entregas||[];
  const totViandas=suma(entregas,costoVianda);
  const viandasPend=suma(entregas.filter(w=>!w.paid),costoVianda);
  const efectivo=(data.cashBudget&&data.cashBudget.amountARS)||0;
  const fijosTodos=totFijos+totLimpieza+totViandas+efectivo;

  const tiempoReal=totTarjetas-totReintegros+totCuentas+fijosTodos;
  const resumen=suma(data.cards||[],c=>(c.totalResumen||0)-suma(c.deductions||[],d=>d.amount));
  const porResumenes=resumen-totReintegros+totCuentas+fijosTodos;
  // El resumen es la fuente de verdad, pero recién cuando el mes terminó y están los de todas las tarjetas que se usaron.
  const usados=new Set([...conTarjeta.map(m=>m.l4),...cuotas.map(c=>c.last4)].filter(Boolean));
  const faltanResumenes=(data.cards||[]).filter(c=>!(c.totalResumen>0)&&(c.last4||"").split(/[^0-9A-Z]+/).some(l=>usados.has(l))).map(c=>c.name);
  const usaResumen=hoy.slice(0,7)>pk&&resumen>0&&faltanResumenes.length===0;
  const gastado=usaResumen?porResumenes:tiempoReal;
  const ingresos=suma(data.incomes||[],i=>i.amount);

  const [yy,mm]=pk.split("-").map(Number);
  const diasMes=new Date(yy,mm,0).getDate();
  const esActual=hoy.slice(0,7)===pk;
  const dia=esActual?Number(hoy.slice(8,10)):diasMes;
  const puntuales=suma(pareja.filter(m=>(m.categoria==="puntual"||m.categoria==="vacaciones")&&m.monto>0),m=>m.monto);
  const variable=totTarjetas-totCuotas-totReintegros+totCuentas-puntuales;
  const proyeccion=esActual?variable/dia*diasMes+puntuales+totCuotas+fijosTodos:null;

  const cat={};
  pareja.forEach(m=>{const k=m.categoria||"__sin";cat[k]=(cat[k]||0)+m.monto});
  tarjetas.forEach(t=>t.manuales.forEach(m=>{cat.__manual=(cat.__manual||0)+(m.monto||0)}));
  if(totCuotas)cat.__cuotas=totCuotas;
  if(totFijos)cat.__fijos=totFijos;
  if(totViandas)cat.__viandas=totViandas;
  if(totLimpieza)cat.__limpieza=totLimpieza;
  if(efectivo)cat.__efectivo=efectivo;
  const NOM={__sin:"Sin categoría",__manual:"Cargado a mano",__cuotas:"Cuotas de compras anteriores",__fijos:"Alquiler y egresos fijos",__viandas:"Viandas",__limpieza:"Limpieza",__efectivo:"Efectivo no registrado"};
  const categorias=Object.entries(cat).filter(([,v])=>Math.abs(v)>=1).map(([k,v])=>({k,nombre:NOM[k]||CATEGORIAS[k]||k.replace(/_/g," "),monto:v})).sort((a,b)=>b.monto-a.monto);

  const tit={};pareja.forEach(m=>{tit[m.titular]=(tit[m.titular]||0)+m.monto});
  const titulares=Object.entries(tit).map(([k,v])=>({k,monto:v})).sort((a,b)=>b.monto-a.monto);

  const bbva=-suma(reintegros.filter(m=>m.source==="reintegro_bbva"),m=>m.monto);
  const sinCategoria=pareja.filter(m=>!m.categoria&&m.medio!=="reintegro");
  const pendientes=movs.filter(m=>m.asignacion==="pendiente"&&m.aprobado&&!m.ingreso);
  const limite=suma(tarjetas,t=>t.limite);
  return{pareja,conTarjeta,cuentas,reintegros,tarjetas,sinTarjeta,cuotas,totTarjetas,totCuotas,totSinTarjeta,totReintegros,totCuentas,totFijos,totLimpieza,limpiezaPend,totViandas,viandasPend,costoVianda,efectivo,fijosTodos,
    tiempoReal,resumen,porResumenes,usaResumen,faltanResumenes,terminado:hoy.slice(0,7)>pk,gastado,ingresos,queda:ingresos-gastado,proyeccion,dia,diasMes,esActual,puntuales,categorias,titulares,bbva,sinCategoria,pendientes,limite};
}

/* ---------- Lectura de datos: la misma para la app y para el servidor ---------- */
// Columnas de consumos_personales. Del JSON "raw" se traen solo los datos que hacen falta.
export const COLS="id,source,source_id,date_created,description,amount,currency_id,categoria,card_last4,card_holder,status,asignacion,motivo,contraparte,inst:raw->installments,tipo:raw->>tipo,dir:raw->>direccion,rl4:raw->>consumo_last4,nota:raw->>nota";
export const hoyAR=()=>fDia.format(new Date());
const siguiente=pk=>{const[y,m]=pk.split("-").map(Number);return`${m===12?y+1:y}-${String(m%12+1).padStart(2,"0")}`};
// El mes corta a las 00:00 de Argentina.
export const leerMovs=async(sb,pk)=>{const{data,error}=await sb.from("consumos_personales").select(COLS).gte("date_created",`${pk}-01T00:00:00-03:00`).lt("date_created",`${siguiente(pk)}-01T00:00:00-03:00`).order("date_created",{ascending:false});if(error)throw error;return data||[]};
export const leerCuotas=async(sb,pk)=>{const{data,error}=await sb.from("v_arrastre_cuotas").select("last4,comercio,monto_cuota,cuota_num,cuota_total").eq("mes",pk);if(error)throw error;return(data||[]).map(r=>({last4:r.last4||"",detalle:r.comercio||"",num:r.cuota_num,total:r.cuota_total,monto:Number(r.monto_cuota)||0}))};
export async function resumenMes(sb,pk,hoy=hoyAR()){
  const[{data:per,error},filas,cuotas]=await Promise.all([sb.from("periods").select("data").eq("id",pk).maybeSingle(),leerMovs(sb,pk),leerCuotas(sb,pk)]);
  if(error)throw error;
  const data=(per&&per.data)||{};
  return{data,M:calcularMes({data,movs:filas.map(r=>aMovimiento(r,data.dollarRate||0)),cuotas,pk,hoy})};
}
