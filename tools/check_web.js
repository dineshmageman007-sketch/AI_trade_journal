// How to run:  node tools/check_web.js      (needs only Node 18+, no internet)
// 1) syntax-checks the loader + app scripts inside web/index.html
// 2) checks every element id the code uses exists
// 3) simulates TWO devices syncing through a fake GitHub (push, pull, conflict, charts)
const fs=require('fs'),vm=require('vm'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'../web/index.html'),'utf8');
const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
const loader=scripts.find(m=>!/id="app"/.test(m[1]))[2],app=scripts.find(m=>/id="app"/.test(m[1]))[2];
new vm.Script(loader);new vm.Script(app);console.log('ok  syntax: loader + app');
const ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]));
const used=[...app.matchAll(/\$\('([A-Za-z_][\w-]*)'\)/g)].map(m=>m[1]);
const missing=[...new Set(used)].filter(i=>!ids.has(i));
if(missing.length){console.log('FAIL missing ids:',missing);process.exit(1)}console.log('ok  all $("id") targets exist ('+new Set(used).size+')');
// ---- TP1 / TP2 partial close ----
{const ca=app.indexOf('function tpSplit('),cb=app.indexOf('// Strategic split');const C=new vm.Script(app.slice(ca,cb)+';({calc,tpSplit})').runInNewContext({});
 const near=(x,y)=>Math.abs(x-y)<1e-9;let bad=0;const ck=(ok,m)=>{if(!ok){bad++;console.log('FAIL '+m)}else console.log('ok  '+m)};
 const base={type:'Long',lev:5,open:100,close:110,exit:'Taker',fund:0},one=C.calc(base,1000);
 ck(C.calc({...base,tp1:'',tp1p:''},1000).net===one.net,'empty TP1 = old single-exit result');
 ck(C.calc({...base,tp1:105,tp1p:100},1000).net===one.net&&C.calc({...base,tp1:105,tp1p:0},1000).net===one.net,'TP1 % of 0 or 100 is ignored');
 const two=C.calc({...base,tp1:105,tp1p:50},1000);ck(near(two.pl,0.5*5000*0.05+0.5*5000*0.10),'gross P/L = 50% at +5% and 50% at +10%');
 ck(near(two.mv,7.5),'weighted price move 7.5%');
 const sh=C.calc({...base,type:'Short',open:100,close:90,tp1:95,tp1p:25},1000);ck(near(sh.pl,0.25*5000*0.05+0.75*5000*0.10),'short: 25% at TP1, 75% at TP2');
 const lo=C.calc({...base,tp1:105,tp1p:50,close:95},1000);ck(near(lo.pl,0.5*5000*0.05-0.5*5000*0.05),'TP1 hit then stopped at entry-5% = break-even gross');
 if(bad){process.exit(1)}}
// ---- in-app UI update: head script scenarios ----
{const hs=scripts.find(m=>/IN-APP UI UPDATE/.test(m[2]));if(!hs){console.log('FAIL head update script missing');process.exit(1)}
 const run=(store,ownVer,wasOvr)=>{const out={written:null,listeners:{}};const W={__OVR:wasOvr?1:undefined,addEventListener:(n,f)=>{out.listeners[n]=f}};
  const ctx={window:W,localStorage:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]}},addEventListener:W.addEventListener,
   document:{querySelector:()=>({content:String(ownVer)}),open(){},write:h=>{out.written=h},close(){}}};
  new vm.Script(hs[2]).runInNewContext(ctx);if(out.listeners.DOMContentLoaded)out.listeners.DOMContentLoaded();out.W=W;return out};
 const mk=v=>'<meta name="tj-ui" content="'+v+'">X';let bad=0;const ck=(o,m)=>{if(!o){bad++;console.log('FAIL '+m)}else console.log('ok  '+m)};
 let st={};let r=run(st,1);ck(!r.written&&!r.W.__SKIP,'no uploaded update: page starts normally');
 st={tj_ui:mk(2)};r=run(st,1);ck(r.written===mk(2)&&st.tj_ui_boot==='1','newer upload replaces the page and sets the boot flag');
 st={tj_ui:mk(1)};r=run(st,1);ck(r.written===mk(1),'equal version upload is used');
 st={tj_ui:mk(1)};r=run(st,3);ck(!r.written&&!st.tj_ui,'older upload than built-in is discarded');
 st={tj_ui:mk(5),tj_ui_boot:'1'};r=run(st,1);ck(!r.written&&!st.tj_ui&&!!st.tj_ui_msg,'crash last time: upload dropped + message');
 st={tj_ui:mk(5)};r=run(st,1,true);ck(!r.written,'the uploaded page itself does not loop');
 if(bad)process.exit(1)}
// ---- sync simulation ----
const a=app.indexOf('function sigOf('),b=app.indexOf('function openSync');const block=app.slice(a,b);
const server={files:{},n:0};
const resp=(code,body,raw,blob)=>({ok:code<300,status:code,json:async()=>body,text:async()=>raw??JSON.stringify(body),blob:async()=>blob});
async function fakeFetch(url,o={}){const p=url.replace('https://api.github.com/repos/o/r','').split('?')[0];const m=(o.method||'GET');
 const listDir=d=>{const pre=d?d+'/':'';const o2={};for(const k of Object.keys(server.files)){if(!k.startsWith(pre))continue;const rest=k.slice(pre.length),i=rest.indexOf('/');if(i<0)o2[rest]={name:rest,type:'file',sha:server.files[k].sha};else o2[rest.slice(0,i)]={name:rest.slice(0,i),type:'dir',sha:'d'}}return Object.values(o2)};
 if(m==='GET'&&(/^\/contents\/?$/.test(p)||p==='/contents/p'||p==='/contents/charts'||/^\/contents\/p\/[^/]+$/.test(p)||p==='/contents/app')){const d=decodeURIComponent(p.replace(/^\/contents\/?/,''));if(server.staleOnce&&/^p\/[^/]+$/.test(d)){server.staleOnce=false;return resp(404,{message:'stale'})}const l=listDir(d);return l.length?resp(200,l):resp(404,{message:'nf'})}
 if(m==='DELETE'){const k=decodeURIComponent(p.slice(10)),ex=server.files[k];if(!ex||JSON.parse(o.body).sha!==ex.sha)return resp(409,{message:'sha'});delete server.files[k];return resp(200,{})}
 if(m==='GET'&&p.startsWith('/contents/')){const f=server.files[decodeURIComponent(p.slice(10))];return f?resp(200,{},f.text,Buffer.from(f.b64,'base64')):resp(404,{message:'nf'})}
 if(m==='PUT'){const k=decodeURIComponent(p.slice(10)),body=JSON.parse(o.body),ex=server.files[k];if(ex&&body.sha!==ex.sha)return resp(409,{message:'sha mismatch'});
  server.files[k]={sha:'s'+(++server.n),text:Buffer.from(body.content,'base64').toString('utf8'),b64:body.content};return resp(200,{content:{sha:server.files[k].sha}})}
 return resp(500,{message:'unhandled '+m+' '+p})}
function device(name,confirmAnswer,me,uiv){const ls={};const el=new Proxy({},{get:()=>'',set:()=>true});
 const win={};const ctx=vm.createContext({console,Buffer,window:win,fetch:fakeFetch,URL:{createObjectURL:b=>b},TextEncoder,TextDecoder,btoa,atob,navigator:{onLine:true},setTimeout:(f)=>0,clearTimeout(){},
  localStorage:{getItem:k=>ls[k]||null,setItem:(k,v)=>{ls[k]=v},removeItem:k=>{delete ls[k]}},location:{reload(){win.__RELOADED=1}},document:{querySelector:()=>null},alert:m=>console.log('   alert['+name+']',m.slice(0,60)),confirm:()=>confirmAnswer,
  FileReader:class{readAsDataURL(b){this.result='data:x;base64,'+Buffer.from(b).toString('base64');setTimeout(()=>this.onload(),0)}}});
 const src=`var D={journal:{list:[{id:'i1',name:'Main',trades:[]}]},paper:{list:[]},compound:{trades:[]},strategic:{trades:[]},auto:{trades:[]},ui:{}};
 var UIV=${uiv||1},$=()=>({textContent:'',value:'',showModal(){},close(){}}),norm=x=>x,render=()=>{},restoreUI=()=>{},flushLocal=()=>{},CHB={},CHN=new Set(),chPut=async(n,b)=>{CHB[n]=b;CHN.add(n)},chBlob=async n=>CHB[n];
 ${block}
 ({syncApp,uiCheck,W:window,prList,viewLoad,migrateLegacy,useProfile,setRO(v){window.__RO=v},syncNow,connect(){SY.repo='o/r';SY.token='t';SY.me=${JSON.stringify(me||'Dinesh')};SY.dirty=hasData()},addTrade(t,mt){D.journal.list[0].trades.push(t);D.mt=mt||Date.now();SY.dirty=true},sigOf,get LS(){return{tj_lost:localStorage.getItem('tj_lost')}},setUi(){D.ui.sec='x'+Math.random()},addChart(n,d){CHB[n]=Buffer.from(d);CHN.add(n);D.journal.list[0].trades[0].charts=[n]},get D(){return D},get SY(){return SY},CHB})`;
 const o=vm.runInContext(src,ctx);o.ls=()=>ls;return o}
(async()=>{let fail=0;const eq=(c,m)=>{console.log((c?'ok  ':'FAIL ')+m);if(!c)fail++};
 const A=device('A',true),B=device('B',true);
 A.connect();A.addTrade({date:'2026-12-01',open:1,close:2});A.addChart('c1.jpg','IMG1');A.SY.dirty=true;
 await A.syncNow();eq(!!server.files['p/Dinesh/journal.json'],'A pushed p/Dinesh/journal.json to the cloud');eq(!!server.files['charts/c1.jpg'],'A uploaded chart image');
 B.connect();await B.syncNow();eq(B.D.journal.list[0].trades.length===1,'B (empty) pulled A\'s trade');eq(Buffer.from(B.CHB['c1.jpg']).toString()==='IMG1'&&!B.SY.err,'B downloaded the chart image');eq(B.SY.dirty===false,'B marked clean after pull');
 B.addTrade({date:'2026-12-02',open:3,close:4});await B.syncNow();A.SY.busy=false;await A.syncNow();eq(A.D.journal.list[0].trades.length===2,'A pulled B\'s new trade');
 // conflict (no question asked): the NEWER change wins, the other copy is kept in tj_lost
 const now=Date.now();
 A.addTrade({date:'x1',open:1,close:1},now+1000);B.addTrade({date:'y1',open:1,close:1},now+2000);await B.syncNow();await A.syncNow();
 eq(A.D.journal.list[0].trades.some(t=>t.date==='y1')&&!A.D.journal.list[0].trades.some(t=>t.date==='x1'),'conflict: older device (A) takes the newer cloud copy, no prompt');
 eq(!!A.LS.tj_lost,'conflict: the replaced copy is kept (tj_lost)');
 A.SY.busy=false;B.SY.busy=false;
 B.addTrade({date:'y2',open:1,close:1},now+4000);A.addTrade({date:'x2',open:1,close:1},now+5000);await B.syncNow();await A.syncNow();
 eq(JSON.parse(server.files['p/Dinesh/journal.json'].text).journal.list[0].trades.some(t=>t.date==='x2'),'conflict: newer device (A) replaces the older cloud copy, no prompt');
 B.SY.busy=false;await B.syncNow();eq(B.D.journal.list[0].trades.some(t=>t.date==='x2'),'B pulls it next time');
 // UI-only changes (tabs, filters) must never count as a data change
 const s0=A.sigOf();A.setUi();eq(A.sigOf()===s0,'UI-only change does not change the data signature');
 // a trade whose chart image exists nowhere (or has no chart) must NOT cause any error or popup
 A.addTrade({date:'g',open:1,close:1,charts:['ghost.png']});A.SY.busy=false;await A.syncNow();eq(!A.SY.err,'missing chart image: no error, no popup');
 // old device never asked: "keep cloud" style first connect (no signature yet) -> cloud wins
 const C=device('C',false);C.connect();C.addTrade({date:'c-only',open:1,close:1});await C.syncNow();
 eq(!C.D.journal.list[0].trades.some(t=>t.date==='c-only')&&C.D.journal.list[0].trades.length>=3,'first connect with local data: cloud copy wins, nothing asked');
 // unchanged -> no extra push
 const n0=server.n;await C.syncNow();eq(server.n===n0,'no-op sync pushes nothing');
 // stale (cached) file listing must recover, not fail
 server.staleOnce=true;C.addTrade({date:'after-stale',open:1,close:1});await C.syncNow();
 eq(JSON.parse(server.files['p/Dinesh/journal.json'].text).journal.list[0].trades.some(t=>t.date==='after-stale')&&!C.SY.err,'stale listing: recovered without error');
 // ---- profiles ----
 const H=device('H',true,'Hari');H.connect();H.addTrade({date:'hari1',open:1,close:1});await H.syncNow();
 eq(!!server.files['p/Hari/journal.json']&&!JSON.parse(server.files['p/Dinesh/journal.json'].text).journal.list[0].trades.some(t=>t.date==='hari1'),'friend (Hari) gets a separate journal; Dinesh\'s file is untouched');
 eq((await A.prList()).join()==='Dinesh,Hari','profile list shows both people');
 const V=await A.viewLoad('Hari');eq(V.journal.list[0].trades.some(t=>t.date==='hari1'),'Dinesh can load Hari\'s journal to view it');
 A.setRO(true);const before=server.n;A.addTrade({date:'must-not-sync',open:1,close:1});A.SY.busy=false;await A.syncNow();A.setRO(false);
 eq(server.n===before,'while viewing someone else, nothing is pushed');
 server.files['journal.json']={sha:'L1',text:JSON.stringify({journal:{list:[{id:'i1',name:'Main',trades:[{date:'legacy1'}]}]},paper:{list:[]},compound:{trades:[]},strategic:{trades:[]},auto:{trades:[]},ui:{},mt:1}),b64:''};
 const M=device('M',true,'Ravi');M.connect();await M.migrateLegacy('Ravi');
 eq(!server.files['journal.json']&&JSON.parse(server.files['p/Ravi/journal.json'].text).journal.list[0].trades[0].date==='legacy1','original journal moved to p/Ravi, old root file removed');
 await M.useProfile('Ravi','moved');eq(M.D.journal.list[0].trades.some(t=>t.date==='legacy1')&&!M.SY.err,'device pulls the moved journal');
 const W=device('W',true,'Newbie');W.connect();await W.useProfile('Newbie','create');eq(!!server.files['p/Newbie/journal.json'],'new profile is created in the cloud');

 // ---- app UI update through the repo (app/index.html) ----
 {const mk=v=>'<title>AI Trade Journal</title><meta name="tj-ui" content="'+v+'"><script id="app" type="text/plain">var a='+v+';</scr'+'ipt>';
  const U1=device('U1',true,'Dinesh',1),U2=device('U2',true,'Dinesh',1);U1.connect();U2.connect();
  eq(U1.uiCheck('junk').err&&!U1.uiCheck('<title>AI Trade Journal</title><meta name="tj-ui" content="3"><script id="app" type="text/plain">var a=;</scr'+'ipt>').ver,'uiCheck rejects junk and files with a code error');
  U1.ls().tj_ui=mk(2);await U1.syncApp();eq(!!server.files['app/index.html']&&server.files['app/index.html'].text===mk(2),'device with an uploaded UI pushes it to app/index.html');
  eq(await U2.syncApp()===true&&U2.ls().tj_ui===mk(2),'second device downloads the newer UI by itself');
  eq(await U2.syncApp()===false,'no repeat download once up to date');
  U1.ls().tj_ui=mk(3);await U1.syncApp();eq(server.files['app/index.html'].text===mk(3),'a newer upload replaces the cloud copy');
  eq(await U2.syncApp()===true&&U2.ls().tj_ui===mk(3),'second device picks up the next version');
  const U3=device('U3',true,'Dinesh',9);U3.connect();eq(await U3.syncApp()===false&&!U3.ls().tj_ui,'a device whose built-in UI is newer ignores an older cloud UI');
  U2.ls().tj_ui_bad=server.files['app/index.html'].sha;U2.ls().tj_ui=undefined;delete U2.ls().tj_ui;U2.SY.appsha='';
  const U4=device('U4',true,'Dinesh',1);U4.connect();U4.ls().tj_ui_bad=server.files['app/index.html'].sha;eq(await U4.syncApp()===false&&!U4.ls().tj_ui,'a UI that crashed on this device is not downloaded again');
  const U5=device('U5',true,'Dinesh',1);U5.connect();U5.SY.noapp=true;eq(await U5.syncApp()===false&&!U5.ls().tj_ui,'with the option off nothing is downloaded');
  await U1.syncNow();eq(!U1.SY.err,'normal sync still works next to the app check');
  const U6=device('U6',true,'Dinesh',1);U6.connect();await U6.syncNow();eq(U6.W.__RELOADED===1&&!!U6.ls().tj_ui,'sync downloads the UI and restarts the app screen');
 }
 console.log(fail?'\n'+fail+' FAILED':'\nall checks passed');process.exit(fail?1:0)})();
