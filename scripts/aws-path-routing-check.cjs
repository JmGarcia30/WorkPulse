const assert=require('assert/strict'),Module=require('module');require('tsx/cjs');
const origin='https://workpulse-54-79-119-77.sslip.io',host=new URL(origin).host;
const load=Module._load;Module._load=function(n,p,m){if(n==='server-only')return {};if(n==='@/lib/db/prisma')return {prisma:{organization:{findUnique:async input=>input.where.slug==='company-a'?{id:'synthetic-org-a',slug:'company-a'}:null},organizationSlugAlias:{findUnique:async()=>null}}};return load.call(this,n,p,m)};
process.env.PLATFORM_ROOT_DOMAIN=host;process.env.PLATFORM_PUBLIC_ORIGIN=origin;process.env.WORKPULSE_PATH_TENANCY='1';process.env.WORKPULSE_DEPLOYMENT='aws-evaluation';
const {proxy}=require('../src/proxy.ts'),{NextRequest}=require('next/server'),{ROUTING_CONTEXT_HEADER,readRoutingContext}=require('../src/lib/tenant/routing-context.ts');
function request(path){return new NextRequest('http://127.0.0.1:3000'+path,{headers:{host,'x-forwarded-host':host,'x-workpulse-tenant-slug':'forged',[ROUTING_CONTEXT_HEADER]:'forged'}});}
(async()=>{
for(const path of ['/api/resumes/synthetic-doc','/api/reports/analytics','/api/attendance/rfid/kiosk','/api/attendance/rfid/scan','/attendance-kiosk']){
const r=await proxy(request('/w/company-a'+path));assert.equal(r.status,200);assert.equal(new URL(r.headers.get('x-middleware-rewrite')).pathname,path);
const headers=new Headers();for(const [k,v]of r.headers)if(k.startsWith('x-middleware-request-'))headers.set(k.slice('x-middleware-request-'.length),v);
assert.equal(readRoutingContext(headers).organizationId,'synthetic-org-a');
}
for(const path of ['/api/resumes/synthetic-doc','/attendance-kiosk'])assert.equal((await proxy(request('/w/company-unknown'+path))).status,404);
for(const path of ['/api/cron/close-jobs','/api/email-integration/google/start','/api/email-integration/google/callback'])assert.equal((await proxy(request('/w/company-a'+path))).status,404);
const login=await proxy(request('/login'));const location=new URL(login.headers.get('location'));assert.equal(location.port,'');assert.equal(location.origin,origin);assert.equal(location.pathname,'/workspace-discovery');
console.log('PASS signed tenant API/report/private-file/kiosk path routing, unknown-tenant rejection, public-route exclusion and canonical redirect');
})().catch(e=>{console.error('AWS path routing verification failed: '+e.message);process.exitCode=1});