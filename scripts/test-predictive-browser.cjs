/* eslint-disable @typescript-eslint/no-require-imports -- Local Chromium integration harness. */
const assert=require('node:assert/strict'), path=require('node:path'), fs=require('node:fs');
const {spawn}=require('node:child_process');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
module.exports=async function({port,tokens,check,directory}){
 let chrome,ws; const pending=new Map();let id=0,loadWaiter;
 try{
 chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-proxy-server','--no-first-run','--disable-background-networking','--host-resolver-rules=MAP *.localhost 127.0.0.1','--remote-debugging-port=9257','--user-data-dir='+path.resolve('.analytics-local/chrome'),'about:blank'],{windowsHide:true,stdio:'ignore'});
 let target;
 for(let i=0;i<100;i++){try{target=(await(await fetch('http://127.0.0.1:9257/json')).json()).find(x=>x.type==='page');if(target)break;}catch{}await pause(100);}
 assert(target,'Chrome target');
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.method==='Page.loadEventFired'&&loadWaiter){loadWaiter();loadWaiter=null;}if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);clearTimeout(p.timer);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result);}};
 function send(method,params={}){return new Promise((resolve,reject)=>{const n=++id;const timer=setTimeout(()=>{pending.delete(n);reject(Error('CDP_TIMEOUT:'+method));},30000);pending.set(n,{resolve,reject,timer});ws.send(JSON.stringify({id:n,method,params}));});}
 async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});assert(!r.exceptionDetails,'browser evaluation');return r.result.value;}
 await send('Page.enable');await send('Network.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
 async function navigate(slug,token,route='/dashboard/analytics'){
 await send('Network.clearBrowserCookies');
 if(token){const result=await send('Network.setCookie',{name:'__Host-workpulse_session',value:token,url:'http://'+slug+'.localhost:'+port,path:'/',secure:true,httpOnly:true,sameSite:'Lax'});assert(result.success,'test session cookie accepted');}
 const loaded=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('PAGE_LOAD_TIMEOUT')),30000);loadWaiter=()=>{clearTimeout(timer);resolve();};});
 await send('Page.navigate',{url:'http://'+slug+'.localhost:'+port+route});await loaded;
 for(let i=0;i<200;i++){let state;try{state=await evaluate('({ready:document.readyState==="complete",text:document.body?.innerText||"",path:location.pathname})');}catch(error){if(/context|browser evaluation/i.test(error.message)){await pause(100);continue;}throw error;}if(state?.ready&&(/HR Analytics|Sign in|Welcome Back|Access Denied/.test(state.text)||state.path.includes('login')))return state;await pause(100);}
 throw Error('BROWSER_PAGE_TIMEOUT');
 }
 let state=await navigate('predictive',tokens.hr);
 check(state.text.includes('Forecasts and HR recommendations')&&state.text.includes('Estimated weekly attendance rate')&&state.text.includes('Estimated weekly application volume'),'browser: Pro forecasts render with sufficient history');
 const exported=await evaluate('(async()=>{const r=await fetch("/api/reports/analytics");return {status:r.status,type:r.headers.get("content-type"),bytes:(await r.arrayBuffer()).byteLength}})()');
 check(exported.status===200&&exported.type.includes('application/pdf')&&exported.bytes>1000,'browser: Pro analytics PDF export succeeds');
 check(state.text.includes('Workforce Overview')&&state.text.includes('Payroll Overview'),'browser: descriptive sections preserved');
 await evaluate('document.querySelectorAll("main details").forEach(d=>d.open=true)');
 check((await evaluate('document.querySelectorAll("main details[open] table").length'))>=4,'browser: methods, history and backtest tables expand');
 await evaluate('document.querySelector("section[aria-label=\\"Predictive and prescriptive analytics\\"]").scrollIntoView()');
 await send('Page.captureScreenshot',{format:'png'}).then(r=>fs.writeFileSync(path.join(directory,'analytics-desktop.png'),Buffer.from(r.data,'base64')));
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 check(await evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'),'browser: mobile dashboard has no page overflow');
 check(await evaluate('[...document.querySelectorAll("main article")].every(a=>a.getBoundingClientRect().right<=innerWidth&&a.scrollWidth<=a.clientWidth+1)'), 'browser: forecast cards contain expanded tables without clipping');
 await evaluate('document.querySelector("section[aria-label=\\"Predictive and prescriptive analytics\\"]").scrollIntoView()');
 await send('Page.captureScreenshot',{format:'png'}).then(r=>fs.writeFileSync(path.join(directory,'analytics-mobile.png'),Buffer.from(r.data,'base64')));
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
 state=await navigate('empty-forecast',tokens.empty);
 check(state.text.includes('Insufficient historical data')&&state.text.includes('No verified actionable trend'),'browser: sparse history shows unavailable forecasts and no recommendation');
 state=await navigate('basic-forecast',tokens.basic);
 check(await evaluate('(async()=> (await fetch("/api/reports/analytics")).status)()')===403,'browser: Basic analytics PDF export denied');
 check(state.text.includes('Basic analytics')&&!state.text.includes('Forecasts and HR recommendations'),'browser: Basic cannot receive advanced forecast markup');
 state=await navigate('predictive',tokens.manager);
 check(state.path==='/dashboard'&&!state.text.includes('Forecasts and HR recommendations'),'browser: hiring manager denied analytics');
 state=await navigate('predictive',tokens.basic);
 check(state.path.includes('login')&&!state.text.includes('Forecasts and HR recommendations'),'browser: cross-tenant session denied');
 state=await navigate('predictive',null);
 check(state.path.includes('login')&&!state.text.includes('Forecasts and HR recommendations'),'browser: anonymous access denied');
 }finally{ws?.close();chrome?.kill();}
};
