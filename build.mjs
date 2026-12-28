// npm run build  → index.html y assets/ (lo que se publica)      npm run demo → demo.html (un solo archivo, con datos guardados)
import{build}from"esbuild";import postcss from"postcss";import tailwind from"tailwindcss";import fs from"fs";import path from"path";import crypto from"crypto";
const DEMO=process.argv.includes("--demo");
// Si cambió el cálculo hay que subirle la versión: así el servidor puede avisar si quedó con una vieja.
{const t=fs.readFileSync("src/calculo.js","utf8"),version=t.match(/VERSION="([^"]+)"/)[1],huella=crypto.createHash("sha256").update(t.replace(/VERSION="[^"]+"/,"")).digest("hex").slice(0,16);
const ant=fs.existsSync("calculo.json")?JSON.parse(fs.readFileSync("calculo.json","utf8")):{};
if(ant.version===version&&ant.huella!==huella)throw new Error("Cambió src/calculo.js: subile VERSION y volvé a publicarlo también en la función resumen-mes.");
if(!DEMO)fs.writeFileSync("calculo.json",JSON.stringify({version,huella})+"\n");}
const F="node_modules/@fontsource-variable/archivo/files/";
const fuentes=[["archivo-latin-wdth-normal.woff2","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"]];
const hash=b=>crypto.createHash("sha256").update(b).digest("hex").slice(0,8);
const cara=(src,r)=>`@font-face{font-family:"Archivo";font-style:normal;font-display:swap;font-weight:100 900;font-stretch:62% 125%;src:url(${src}) format("woff2");unicode-range:${r}}`;
const css=async letras=>{const e=letras+fs.readFileSync("src/estilos.css","utf8");const r=await postcss([tailwind({content:["src/*.jsx"],corePlugins:{preflight:true}})]).process(e,{from:"src/estilos.css"});const{transform}=await import("esbuild");return(await transform(r.css,{loader:"css",minify:true})).code};
const demoPlugin={name:"demo",setup(b){b.onResolve({filter:/\/supabase\.js$/},()=>({path:path.resolve("src/supabase.demo.js")}))}};
const comun={entryPoints:["src/app.jsx"],bundle:true,minify:true,format:"esm",target:["es2020"],define:{"process.env.NODE_ENV":'"production"'},loader:{".json":"json"},jsx:"transform",legalComments:"none"};
const cabeza=x=>`<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/><title>Finanzas E&amp;L</title><meta name="theme-color" content="#12523E"/>${x}</head>`;
if(DEMO){
  const js=await build({...comun,write:false,plugins:[demoPlugin],format:"iife",external:[]});
  const letras=fuentes.map(([f,r])=>cara("data:font/woff2;base64,"+fs.readFileSync(F+f).toString("base64"),r)).join("");
  fs.writeFileSync("demo.html",cabeza(`<style>${await css(letras)}</style>`)+`<body><div id="root"></div><script>${js.outputFiles[0].text.replace(/<\/script/g,"<\\/script")}</script></body></html>`);
  console.log("demo.html",(fs.statSync("demo.html").size/1024).toFixed(0)+" KB");
}else{
  fs.rmSync("assets",{recursive:true,force:true});fs.mkdirSync("assets",{recursive:true});
  const r=await build({...comun,outdir:"assets",splitting:true,entryNames:"[name]-[hash]",chunkNames:"[name]-[hash]",metafile:true});
  const ent=Object.entries(r.metafile.outputs).find(([,o])=>o.entryPoint==="src/app.jsx")[0];
  const letras=fuentes.map(([f,u])=>{fs.copyFileSync(F+f,"assets/"+f);return cara("./"+f,u)}).join("");
  const c=await css(letras);const cn=`assets/estilos-${hash(c)}.css`;fs.writeFileSync(cn,c);
  for(const f of fs.readdirSync("publico"))fs.copyFileSync("publico/"+f,f);
  fs.writeFileSync("index.html",cabeza(`<link rel="manifest" href="manifest.json"/><link rel="icon" href="icono.svg" type="image/svg+xml"/><link rel="apple-touch-icon" href="icono-192.png"/><link rel="preload" href="assets/${fuentes[0][0]}" as="font" type="font/woff2" crossorigin/><link rel="stylesheet" href="${cn}"/>`)+`<body><div id="root"></div><script type="module" src="${ent}"></script></body></html>\n`);
  for(const f of fs.readdirSync("assets"))console.log(f,(fs.statSync("assets/"+f).size/1024).toFixed(0)+" KB");
}
