const fs=require('fs'),assert=require('assert/strict'),crypto=require('crypto'),Module=require('module');
process.umask(0o077);require('tsx/cjs');
const load=Module._load;Module._load=function(n,p,m){if(n==='server-only')return {};return load.call(this,n,p,m)};
const {PrismaClient}=require('@prisma/client'),db=new PrismaClient({log:[],transactionOptions:{maxWait:10000,timeout:30000}});
(async()=>{
assert(process.env.WORKPULSE_DEPLOYMENT==='aws-evaluation'&&process.env.VERCEL_ENV==='preview'&&process.env.WORKPULSE_DB_PROJECT_ID==='raspy-brook-05391578','Evaluation safeguards required');
const [i]=await db.$queryRawUnsafe("SELECT current_database() AS db,current_setting('neon.branch_id',true) AS branch,current_setting('neon.endpoint_id',true) AS endpoint");
assert(i.db==='workpulse_eval'&&i.branch==='br-dawn-grass-biw90lew'&&i.endpoint==='ep-soft-river-biggpw3d','Evaluation identity required');
const output='/etc/workpulse/platform-administrator.json';
if(await db.platformAdministrator.count()!==0){assert(fs.existsSync(output),'Existing administrator must be managed by the operator');console.log('Evaluation administrator already provisioned; no account changed.');return;}
const account={name:'WorkPulse Evaluation Administrator',email:'platform-admin@evaluation.invalid',password:crypto.randomBytes(30).toString('base64url'),origin:process.env.PLATFORM_PUBLIC_ORIGIN,createdAt:new Date().toISOString()};
fs.writeFileSync(output,JSON.stringify(account,null,2),{flag:'wx',mode:0o600});
try{await require('../src/features/platform-admin/service.ts').provisionInitialAdministrator(db,account);}catch(e){fs.unlinkSync(output);throw e;}
console.log(JSON.stringify({administratorProvisioned:true,email:account.email,credentialFile:output,passwordPrinted:false,organizationsCreated:0}));
})().catch(()=>{console.error('Guarded administrator setup failed; no credentials printed.');process.exitCode=1}).finally(()=>db.$disconnect());