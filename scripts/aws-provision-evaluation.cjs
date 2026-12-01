const fs=require('fs'),assert=require('assert/strict'),crypto=require('crypto'),path=require('path');
const {createRequire}=require('module');const req=createRequire(path.join(process.cwd(),'package.json'));
const args=process.argv.slice(2),configPath=args[args.indexOf('--config')+1];
if(!args.includes('--config')||!configPath)throw Error('Pass --config with two approved organization names; default is dry run.');
const config=JSON.parse(fs.readFileSync(configPath,'utf8'));
assert(Array.isArray(config.organizations)&&config.organizations.length===2,'Exactly two organizations are required');
const reserved=new Set(['www','app','api','admin','assets','static','saga','st-aloysius','platform']);
for(const org of config.organizations){assert(typeof org.name==='string'&&org.name.trim().length>=3,'Organization names are required');assert(/^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/.test(org.slug)&&!reserved.has(org.slug),'Provide a unique non-reserved slug');assert(typeof org.timeZone==='string');new Intl.DateTimeFormat('en',{timeZone:org.timeZone});}
assert(new Set(config.organizations.map(o=>o.slug)).size===2,'Slugs must differ');
if(!args.includes('--apply')){console.log(JSON.stringify({dryRun:true,databaseWrites:false,organizations:config.organizations.map(o=>({name:o.name,slug:o.slug,url:process.env.PLATFORM_PUBLIC_ORIGIN+'/w/'+o.slug,adminEmail:'admin.'+o.slug+'@evaluation.invalid'}))},null,2));process.exit(0);}
assert(process.env.WORKPULSE_DEPLOYMENT==='aws-evaluation'&&process.env.WORKPULSE_DB_PROJECT_ID==='raspy-brook-05391578','Evaluation deployment required');
assert(process.env.VERCEL_ENV==='preview','Outbound email safeguard required');
const url=new URL(process.env.DATABASE_URL);assert(['ep-soft-river-biggpw3d.c-5.ap-southeast-1.aws.neon.tech','ep-soft-river-biggpw3d-pooler.c-5.ap-southeast-1.aws.neon.tech'].includes(url.hostname)&&url.pathname==='/workpulse_eval','Pinned evaluation database required');
const output='/etc/workpulse/evaluation-accounts.json';assert(!fs.existsSync(output),'Refusing to overwrite account delivery record');
const {PrismaClient}=req('@prisma/client'),{hash}=req('bcryptjs');const db=new PrismaClient({transactionOptions:{maxWait:10000,timeout:120000},log:[]});
(async()=>{
const [identity]=await db.$queryRawUnsafe("SELECT current_database() AS database,current_setting('neon.branch_id',true) AS branch,current_setting('neon.endpoint_id',true) AS endpoint");
assert(identity.database==='workpulse_eval'&&identity.branch==='br-dawn-grass-biw90lew'&&identity.endpoint==='ep-soft-river-biggpw3d','Live database identity mismatch');
const credentials=await Promise.all(config.organizations.map(async o=>{const password=crypto.randomBytes(24).toString('base64url');return {organization:o.name,slug:o.slug,email:'admin.'+o.slug+'@evaluation.invalid',password,passwordHash:await hash(password,12)};}));
const provisioned=await db.$transaction(async tx=>{
assert.equal(await tx.organization.count(),0,'Only a fresh unpopulated evaluation target is supported');
await tx.subscriptionPlan.upsert({where:{tier:'PRO'},update:{},create:{tier:'PRO',name:'Pro Evaluation',description:'Synthetic evaluation entitlement',active:true,advancedAnalytics:true,aiResumeParsing:true,gmailIntegration:true,customBranding:true}});
const records=[];
for(let i=0;i<config.organizations.length;i++){
const input=config.organizations[i],cred=credentials[i];
const org=await tx.organization.create({data:{name:input.name.trim(),slug:input.slug,timeZone:input.timeZone,contactEmail:cred.email}});
await tx.user.create({data:{organizationId:org.id,name:input.name+' Evaluation Administrator',email:cred.email,passwordHash:cred.passwordHash,role:'ORGANIZATION_ADMIN'}});
await tx.organizationSubscription.create({data:{organizationId:org.id,planTier:'PRO',status:'ACTIVE',source:'COMPLIMENTARY',startsAt:new Date(),endsAt:new Date(Date.now()+30*86400000)}});
await tx.job.create({data:{organizationId:org.id,title:'Synthetic Evaluation Recruitment Role',slug:'synthetic-evaluation-role',department:'Evaluation',employmentType:'Full-Time',location:'Synthetic Evaluation',description:'Synthetic data only',responsibilities:'Synthetic evaluation scenario',qualifications:'Synthetic evaluation qualification',requirements:'Synthetic documents only',status:'DRAFT'}});
records.push({organizationId:org.id,slug:org.slug});
}
return records;
});
fs.writeFileSync(output,JSON.stringify({createdAt:new Date().toISOString(),accounts:credentials.map(({passwordHash,...c})=>c)},null,2),{flag:'wx',mode:0o600});
console.log(JSON.stringify({created:provisioned.length,credentialDeliveryFile:output,emailsSent:0,workspaces:provisioned},null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.$disconnect());