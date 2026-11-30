/* eslint-disable @typescript-eslint/no-require-imports -- Owned, loopback-only PostgreSQL and browser verification. */
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),Module=require('node:module');
const assert=require('node:assert/strict'),{randomBytes,createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
assert(['g:/capstone/workpulse-retention','g:/capstone/workpulse-combined'].includes(root.replaceAll('\\','/').toLowerCase()),'Only approved verification worktrees are allowed');
const directory=path.join(root,'docs/predictive-analytics'),local=path.join(root,'.analytics-local');
fs.mkdirSync(local,{recursive:true});fs.mkdirSync(directory,{recursive:true});
const url='postgresql://forecast:local-only@127.0.0.1:55439/workpulse_predictive_disposable';
assert.equal(new URL(url).hostname,'127.0.0.1');
Object.assign(process.env,{DATABASE_URL:url,DIRECT_URL:url,SESSION_SECRET:randomBytes(48).toString('hex'),
 PLATFORM_ROOT_DOMAIN:'localhost:3149',PLATFORM_PUBLIC_ORIGIN:'http://localhost:3149',NEXT_TELEMETRY_DISABLED:'1'});
for(const key of ['VERCEL','VERCEL_ENV','VERCEL_URL'])delete process.env[key];
const results=process.argv.includes('--reuse-build') ? JSON.parse(fs.readFileSync(path.join(directory,'verification.json'),'utf8')).results.filter(result=>result.name==='production-build'&&result.passed) : [];let pg,db,server;
function save(){fs.writeFileSync(path.join(directory,'verification.json'),JSON.stringify({checkedAt:new Date().toISOString(),database:'disposable PostgreSQL on 127.0.0.1:55439',productionAccessed:false,results},null,2)+'\n');}
function check(value,name){assert(value,name);results.push({name,passed:true});console.log('PASS '+name);save();}
async function command(name,args,extra={}){
 const result=await new Promise((resolve,reject)=>{
 const child=cp.spawn(process.execPath,args,{cwd:root,env:{...process.env,...extra},windowsHide:true,stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);child.on('error',reject);
 child.on('close',code=>resolve({code,output}));
 });
 fs.writeFileSync(path.join(directory,name+'.log'),result.output);
 results.push({name,passed:result.code===0,exitCode:result.code});save();
 console.log(name+': '+(result.code===0?'PASS':'FAIL'));
 if(result.code!==0)throw Error(name+' failed\n'+result.output.slice(-4500));
}
async function main(){
 const {default:EmbeddedPostgres}=await import('../.retention-local/node_modules/embedded-postgres/dist/index.js');
 pg=new EmbeddedPostgres({databaseDir:fs.mkdtempSync(path.join(local,'db-')),port:55439,user:'forecast',password:'local-only',persistent:true,createPostgresUser:false,initdbFlags:['--encoding=UTF8','--locale=C'],postgresFlags:['-h','127.0.0.1'],onLog:()=>{},onError:()=>{}});
 await pg.initialise();await pg.start();await pg.createDatabase('workpulse_predictive_disposable');
 await command('prisma-generate',['node_modules/prisma/build/index.js','generate']);
 await command('prisma-validate',['node_modules/prisma/build/index.js','validate']);
 await command('prisma-migrations',['node_modules/prisma/build/index.js','migrate','deploy']);
 await command('forecast-model',['node_modules/tsx/dist/cli.mjs','scripts/test-predictive-model.ts']);
 await command('subscription-domain',['node_modules/tsx/dist/cli.mjs','scripts/test-subscription-domain.ts']);
 await command('existing-analytics',['node_modules/tsx/dist/cli.mjs','scripts/test-h8-analytics.ts']);
 if(process.env.COMBINED_REVISION_VERIFY==='1'){
 const preload=path.join(local,'server-only-preload.cjs');
 fs.writeFileSync(preload,"const Module=require('node:module'),load=Module._load;Module._load=function(name,parent,main){return name==='server-only'?{}:load.call(this,name,parent,main);};\n");
 const attendanceUrl=url+'?schema=batch3_test_'+randomBytes(12).toString('hex');
 await command('attendance-schema-migrations',['node_modules/prisma/build/index.js','migrate','deploy'],{DATABASE_URL:attendanceUrl,DIRECT_URL:attendanceUrl});
 await command('attendance-regression',['--require',preload,'--require','tsx/cjs','scripts/test-h3-attendance.ts'],{DATABASE_URL:attendanceUrl,DIRECT_URL:attendanceUrl});
 await command('ess-regression',['--require',preload,'--require','tsx/cjs','scripts/test-h4-employee-self-service.ts']);
 }

 require('tsx/cjs');
 const {PrismaClient}=require('@prisma/client');db=new PrismaClient({datasources:{db:{url}},log:[]});
 const {shiftDate}=require('../src/features/analytics/forecast.ts');
 const {attendanceDateForInstant,parseAttendanceDate}=require('../src/features/attendance/domain.ts');
 const asOf=new Date(),today=parseAttendanceDate(attendanceDateForInstant(asOf,'Asia/Manila'));
 const monday=today.subtract({days:today.dayOfWeek-1}).toString();
 const day=d=>new Date(d+'T00:00:00Z');
 async function tenant(slug,tier='PRO'){
 const org=await db.organization.create({data:{name:'Synthetic '+slug,slug,timeZone:'Asia/Manila'}});
 const hr=await db.user.create({data:{organizationId:org.id,name:'Synthetic HR',email:slug+'@fixture.invalid',role:'HR_ADMIN'}});
 await db.organizationSubscription.create({data:{organizationId:org.id,planTier:tier,status:'ACTIVE',source:'COMPLIMENTARY',startsAt:new Date(Date.now()-86400000),endsAt:new Date(Date.now()+86400000)}});
 return {org,hr,actor:{userId:hr.id,organizationId:org.id,role:hr.role,email:hr.email,name:hr.name}};
 }
 for(const tier of ['BASIC','PRO'])await db.subscriptionPlan.upsert({where:{tier},update:{},create:{tier,name:tier,description:'Synthetic',advancedAnalytics:tier==='PRO'}});
 const a=await tenant('predictive'),b=await tenant('foreign-forecast'),empty=await tenant('empty-forecast'),basic=await tenant('basic-forecast','BASIC');
 const manager=await db.user.create({data:{organizationId:a.org.id,name:'Synthetic Manager',email:'manager@fixture.invalid',role:'HIRING_MANAGER'}});
 const job=await db.job.create({data:{organizationId:a.org.id,title:'Synthetic role',slug:'synthetic-role',department:'HR',employmentType:'Full-Time',location:'Local',description:'Synthetic',responsibilities:'Synthetic',qualifications:'Synthetic',requirements:'Synthetic',category:'TEACHING'}});
 const workers=[];
 for(let i=0;i<5;i++){
 const employee=await db.employee.create({data:{organizationId:a.org.id,employeeNumber:'TEST-'+i,firstName:'Synthetic',lastName:'Worker '+i,email:'worker'+i+'@fixture.invalid',phone:'0',createdById:a.hr.id}});
 const employment=await db.employmentRecord.create({data:{employeeId:employee.id,jobId:job.id,jobTitle:job.title,department:'HR',employmentCategory:'TEACHING',employmentType:'Full-Time',employmentStatus:'REGULAR',hireDate:day('2020-01-01'),startDate:day('2020-01-01'),effectiveFrom:day('2020-01-01'),salary:100,payFrequency:'MONTHLY',createdById:a.hr.id}});
 workers.push({employee,employment});
 }
 const daily=[];
 for(let week=-16;week<0;week++)for(let i=0;i<5;i++)for(let date=0;date<3;date++)daily.push({organizationId:a.org.id,employeeId:workers[i].employee.id,employmentRecordId:workers[i].employment.id,attendanceDate:day(shiftDate(monday,week*7+date)),timeZoneSnapshot:'Asia/Manila',attendanceStatus:i===0?'ABSENT':'PRESENT',finalizedAt:asOf,lastCalculatedAt:asOf});
 await db.dailyAttendanceRecord.createMany({data:daily});
 // Current-week and non-normal records must not contaminate history.
 await db.dailyAttendanceRecord.create({data:{...daily[0],attendanceDate:day(monday),attendanceStatus:'ABSENT'}});
 for(let week=-17;week<0;week++)for(let i=0;i<2;i++){
 const applicant=await db.applicant.create({data:{firstName:'Synthetic',lastName:'Applicant',email:'app'+week+'-'+i+'@fixture.invalid',phone:'0'}});
 await db.application.create({data:{jobId:job.id,applicantId:applicant.id,coverLetter:'Synthetic',appliedAt:new Date(shiftDate(monday,week*7+1)+'T04:00:00Z'),archivedAt:i===0?asOf:null}});
 }
 const {readAnalytics,readBasicAnalytics}=require('../src/features/analytics/read-model.ts');
 const original=Module._load;let actor=a.actor;
 Module._load=function(name,parent,main){
 if(name==='server-only')return {};
 if(name==='@/lib/db/prisma')return {prisma:db};
 if(name==='@/lib/auth/guards')return {getBackOfficeReadContext:async()=>actor};
 return original.call(this,name,parent,main);
 };
 const {getAnalyticsPageData,getAnalytics}=require('../src/features/analytics/queries.ts');
 const before=await db.dailyAttendanceRecord.count();
 let data=await getAnalyticsPageData();
 check(data.level==='FULL'&&data.forecasts.attendance.prediction===80&&data.forecasts.recruitment.prediction===2,'integration: aggregate attendance and retained/archived application forecasts');
 check(data.forecasts.attendance.history.length===16&&data.forecasts.attendance.evaluation.mae===0,'integration: completed weeks exclude current week; backtesting deterministic');
 check(!JSON.stringify(data.forecasts).includes(workers[0].employee.id),'security: aggregate forecast payload contains no employee identifiers');
 const foreign=await readAnalytics(b.actor,db,{},asOf);
 check(foreign.forecasts.attendance.prediction===null&&foreign.forecasts.recruitment.prediction===null,'security: foreign tenant cannot see populated tenant history');
 const category=await readAnalytics(a.actor,db,{category:'NON_TEACHING'},asOf);
 check(category.forecasts.attendance.prediction===null&&category.forecasts.recruitment.prediction===2,'integration: attendance category scoped; recruitment explicitly organization-wide');
 check((await readBasicAnalytics(a.actor,db,{},asOf)).level==='BASIC','integration: basic descriptive read remains available');
 actor=basic.actor;data=await getAnalyticsPageData();
 check(data.level==='BASIC'&&!('forecasts' in data),'security: Basic entry point does not return advanced forecasts');
 await assert.rejects(()=>getAnalytics(),/SUBSCRIPTION_FEATURE_UNAVAILABLE/);check(true,'security: Basic advanced report entry point denied');
 actor=a.actor;await db.organizationSubscription.update({where:{organizationId:a.org.id},data:{endsAt:new Date(Date.now()-1000)}});
 check((await getAnalyticsPageData()).level==='BASIC','security: expired Pro falls back to Basic');
 await db.organizationSubscription.update({where:{organizationId:a.org.id},data:{endsAt:new Date(Date.now()+86400000)}});
 await assert.rejects(()=>readAnalytics({...a.actor,organizationId:b.org.id},db),/Analytics access/);check(true,'security: forged organization rejected by persisted actor validation');
 await assert.rejects(()=>readAnalytics({...a.actor,userId:manager.id,role:'HIRING_MANAGER'},db),/Analytics access/);check(true,'security: hiring manager role denied');
 await db.user.update({where:{id:a.hr.id},data:{role:'HIRING_MANAGER'}});
 await assert.rejects(()=>readAnalytics(a.actor,db),/Analytics access/);check(true,'security: stale role rejected');
 await db.user.update({where:{id:a.hr.id},data:{role:'HR_ADMIN'}});
 check(await db.dailyAttendanceRecord.count()===before,'integration: analytics reads never mutate attendance');
 // Boundary test demonstrates UTC timestamp conversion into the tenant's Monday.
 const applicant=await db.applicant.create({data:{firstName:'Boundary',lastName:'Fixture',email:'boundary@fixture.invalid',phone:'0'}});
 await db.application.create({data:{jobId:job.id,applicantId:applicant.id,coverLetter:'Synthetic',appliedAt:new Date(shiftDate(monday,-8)+'T17:00:00Z')}});
 const boundary=await readAnalytics(a.actor,db,{},asOf);
 check(boundary.forecasts.recruitment.history.at(-1).records===3,'integration: application bucketing uses local week');
 // Deleting only disposable fixture records inside rollback transactions models gaps safely.
 for(const kind of ['recruitment','attendance']){
 const rollback=Error('ROLLBACK_GAP_FIXTURE');
 try{await db.$transaction(async tx=>{
 const from=day(shiftDate(monday,-21)),to=day(shiftDate(monday,-14));
 if(kind==='recruitment')await tx.application.deleteMany({where:{jobId:job.id,appliedAt:{gte:from,lt:to}}});
 else await tx.dailyAttendanceRecord.deleteMany({where:{organizationId:a.org.id,attendanceDate:{gte:from,lt:to}}});
 const result=await readAnalytics(a.actor,tx,{},asOf);
 const f=result.forecasts[kind],week=f.history.find(row=>row.from===shiftDate(monday,-21));
 check(week.value===null&&week.records===0&&f.prediction===null,'integration: missing '+kind+' week stays unknown instead of zero');
 check(!result.forecasts.recommendations.some(item=>item.kind===kind),'integration: incomplete '+kind+' history cannot generate recommendations');
 throw rollback;
 },{timeout:30000});}catch(error){if(error!==rollback)throw error;}
 }
 if(process.env.COMBINED_REVISION_VERIFY==='1'){
 const service=require('../src/features/retention/service.ts'),domain=require('../src/features/retention/domain.ts');
 const notice=require('../src/features/retention/notice.ts').proposedNotice(a.org.name,null);
 await service.savePolicy(a.actor,{expectedVersion:0,noticeVersion:'1.0',noticeBody:notice,periods:domain.proposedPeriods,approvalReference:'Synthetic combined integration approval',approved:true});
 await db.job.update({where:{id:job.id},data:{status:'CLOSED'}});
 const retained=await db.application.findFirstOrThrow({where:{jobId:job.id,archivedAt:{not:null}}});
 const before=await readAnalytics(a.actor,db,{},asOf),counts=[await db.application.count(),await db.employmentRecord.count()];
 for(const [targetType,targetId] of [['APPLICATION',retained.id],['EMPLOYEE',workers[0].employee.id]])
 await service.recordReview(a.actor,{targetType,targetId,action:'PROTECTION_UPDATED',reason:'Synthetic combined legal preservation reference',legalHold:true,mandatoryPreservation:true,expectedEventId:''});
 const after=await readAnalytics(a.actor,db,{},asOf);
 check(JSON.stringify(before.forecasts)===JSON.stringify(after.forecasts),'combined: retention holds preserve forecasts and aggregate history');
 const dashboard=await require('../src/features/retention/read-model.ts').retentionDashboard(a.actor);
 check([retained.id,workers[0].employee.id].every(id=>dashboard.rows.some(row=>row.id===id&&row.safeguards.length>0)&&dashboard.events.some(event=>event.targetId===id&&event.snapshot.legalHold&&event.snapshot.mandatoryPreservation)),'combined: protected applicant and employee remain visible in retention queues');
 check(await db.application.count()===counts[0]&&await db.employmentRecord.count()===counts[1]&&await db.retentionPolicy.count({where:{organizationId:a.org.id}})===1,'combined: analytics preserves retention policy, applications and employment');
 }

 // Full build regenerates branch-specific Next route types.
 if(process.argv.includes('--reuse-build')){assert(fs.existsSync(path.join(root,'.next/BUILD_ID')),'Previously verified production build required');console.log('Reusing previously verified production build');}
 else await command('production-build',['node_modules/next/dist/bin/next','build','--webpack'],{NODE_ENV:'production'});
 await command('typescript',['node_modules/typescript/bin/tsc','--noEmit','--incremental','false']);
 await command('lint',['node_modules/eslint/bin/eslint.js','src/features/analytics','src/app/(dashboard)/dashboard/analytics/page.tsx','src/app/api/reports/analytics/route.ts','scripts/test-predictive-model.ts','scripts/test-predictive-local.cjs','scripts/test-predictive-browser.cjs']);
 const {SignJWT}=await import('jose');
 async function token(user){
 const value=await new SignJWT({userId:user.id,organizationId:user.organizationId,role:user.role,email:user.email,name:user.name}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setJti(randomBytes(32).toString('hex')).setExpirationTime('1h').sign(new TextEncoder().encode(process.env.SESSION_SECRET));
 await db.staffSession.create({data:{tokenHash:createHash('sha256').update(value).digest('hex'),organizationId:user.organizationId,userId:user.id,expiresAt:new Date(Date.now()+3600000)}});
 return value;
 }
 const tokens={hr:await token(a.hr),basic:await token(basic.hr),empty:await token(empty.hr),manager:await token(manager)};
 const log=fs.openSync(path.join(local,'browser-server.log'),'w');
 server=cp.spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3149'],{cwd:root,env:{...process.env,NODE_ENV:'production'},windowsHide:true,stdio:['ignore',log,log]});
 let ready=false;for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:3149');ready=true;break;}catch{}await new Promise(r=>setTimeout(r,200));}assert(ready,'local server start');
 await require('./test-predictive-browser.cjs')({port:3149,tokens,check,directory});
 check(true,'all predictive verification completed');
}
main().catch(error=>{console.error(error.message);results.push({name:'verification failure',passed:false,error:error.message});save();process.exitCode=1;}).finally(async()=>{
 server?.kill();if(db)await db.$disconnect();if(pg){
 await pg.stop();
 const exitHooks=require('../.retention-local/node_modules/async-exit-hook');
 for(const event of exitHooks.hookedEvents())exitHooks.unhookEvent(event);
 }
});
