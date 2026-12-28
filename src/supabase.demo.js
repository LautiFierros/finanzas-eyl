// Cliente de mentira para la demo: responde con datos guardados y no toca la base real.
import datos from"../datos.demo.json";
export const TABLE_NAME="periods";export const BUCKET="monthly-files";
const D=JSON.parse(JSON.stringify(datos));
const val=(r,k)=>k.split("->").reduce((a,x)=>a==null?a:a[x.replace(/^>/,"")],r);
class Q{
  constructor(t){this.t=t;this.f=[];this.o=null;this.l=null;this.op="select"}
  select(s){this.s=s||"*";return this}
  eq(k,v){this.f.push(r=>String(val(r,k))===String(v));return this}
  neq(k,v){this.f.push(r=>val(r,k)!==v);return this}
  gte(k,v){this.f.push(r=>k==="date_created"?new Date(r[k])>=new Date(v):r[k]>=v);return this}
  lte(k,v){this.f.push(r=>r[k]<=v);return this}
  lt(k,v){this.f.push(r=>k==="date_created"?new Date(r[k])<new Date(v):r[k]<v);return this}
  ilike(k,v){const n=v.replace(/%/g,"").toLowerCase();this.f.push(r=>String(r[k]||"").toLowerCase().includes(n));return this}
  not(){return this} is(){return this}
  maybeSingle(){this.uno=true;return this}
  order(k,o){this.o=[k,o&&o.ascending];return this} limit(n){this.l=n;return this}
  update(v){this.op="update";this.v=v;return this} upsert(v){this.op="upsert";this.v=v;return this} insert(v){this.op="insert";this.v=v;return this} delete(){this.op="delete";return this}
  then(a,b){return Promise.resolve(this.run()).then(a,b)}
  run(){
    const T=D[this.t]=D[this.t]||[];
    if(this.op==="upsert"){(Array.isArray(this.v)?this.v:[this.v]).forEach(v=>{const i=T.findIndex(r=>v.id?r.id===v.id:r.contraparte===v.contraparte);if(i>=0)T[i]={...T[i],...v};else T.push(v)});window.__escrituras=(window.__escrituras||0)+1;return{data:null,error:null}}
    let R=T.filter(r=>this.f.every(f=>f(r)));
    if(this.op==="update"){R.forEach(r=>Object.assign(r,this.v));return{data:null,error:null}}
    if(this.op==="delete"){D[this.t]=T.filter(r=>!R.includes(r));return{data:null,error:null}}
    if(this.o){const[k,asc]=this.o;R=R.slice().sort((a,b)=>(a[k]>b[k]?1:a[k]<b[k]?-1:0)*(asc?1:-1))}
    if(this.l)R=R.slice(0,this.l);
    const al=[...String(this.s||"").matchAll(/(\w+):(raw->>?\w+)/g)];
    const sal={data:R.map(r=>{const o={...r};al.forEach(([,n,p])=>{o[n]=val(r,p.replace("->>","->"))});return JSON.parse(JSON.stringify(o))}),error:null};
    if(this.uno)sal.data=sal.data[0]||null;return sal;
  }
}
const canal={on(){return canal},subscribe(f){f&&setTimeout(()=>f("SUBSCRIBED"),50);return canal}};
export const supabase={
  from:t=>new Q(t==="consumos_personales"?"consumos":t),
  rpc:async(_,p)=>{const r=(D.consumos||[]).find(x=>x.id===p.p_id);if(r)r.asignacion=p.p_asignacion;return{error:null}},
  channel:()=>canal,removeChannel(){},
  auth:{getSession:async()=>({data:{session:{user:{}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>alert("En la demo no hay sesión."),signInWithPassword:async()=>({error:null})},
  storage:{from:()=>({list:async()=>({data:[]}),createSignedUrl:async()=>({data:null}),upload:async()=>({error:{message:"demo"}}),remove:async()=>({})})},
  functions:{invoke:async()=>({error:null})},
};
