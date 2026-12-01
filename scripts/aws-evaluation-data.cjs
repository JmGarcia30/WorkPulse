/* Evaluation-only, dry-run by default. No production configuration is accepted. */
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict');
const args=process.argv.slice(2),configIndex=args.indexOf('--config');
assert(configIndex>=0&&args[configIndex+1],'Pass --config CONFIG.json; add --apply only after names are confirmed.');
const config=JSON.parse(fs.readFileSync(args[configIndex+1],'utf8')),apply=args.includes('--apply');
assert(/^[a-z0-9][a-z0-9-]{1,39}$/.test(config.seedId),'Use a stable seedId');
assert(/^\d{4}-\d{2}-\d{2}$/.test(config.anchorDate)&&!Number.isNaN(Date.parse(config.anchorDate)),'Provide a valid anchorDate');
assert(new Date(config.anchorDate+'T00:00:00Z').toISOString().slice(0,10)===config.anchorDate,'Use an exact calendar date');
assert(config.syntheticDataOnly===true,'Synthetic data declaration required');
assert(Array.isArray(config.organizations)&&config.organizations.length>=2&&config.organizations.length<=5,'Provide SAGA and the approved evaluation organizations');
const reserved=new Set(['app','www','api','admin','platform','register','login','dashboard','employee','careers','w','workspace-discovery','saga']);
for(const o of config.organizations){
if(apply)assert(!/AWAITING CONFIRMED|PLACEHOLDER/i.test(o.name),'Replace all placeholder names before applying');
assert(typeof o.name==='string'&&o.name.trim().length>=2&&o.name.length<=150,'Final organization names are required');
assert(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(o.slug)&&!reserved.has(o.slug),'Invalid/reserved organization slug');
assert(o.slug!=='st-aloysius'||o.sagaAlias===true,'SAGA alias must be explicitly selected');
assert(['BASIC','PRO'].includes(o.plan),'Choose BASIC or PRO explicitly');
new Intl.DateTimeFormat('en',{timeZone:o.timeZone});
for(const [kind,approval] of Object.entries(o.approvals||{})){if(approval){assert(approval.approved===true&&approval.organizationName===o.name&&typeof approval.reference==='string'&&approval.reference.trim().length>=10,'Explicit matching organization approval required for '+kind);}}
}
assert(new Set(config.organizations.map(o=>o.slug)).size===config.organizations.length,'Distinct slugs required');
const people=[['Maya','Reyes'],['Noah','Cruz'],['Isla','Santos'],['Eli','Navarro'],['Ava','Lim'],['Theo','Ramos']];
const plan={seedId:config.seedId,syntheticDataOnly:true,dryRun:!apply,databaseWrites:false,anchorDate:config.anchorDate,organizations:config.organizations.map(o=>({name:o.name,slug:o.slug,plan:o.plan,sagaAlias:o.sagaAlias===true,employees:6,separatedEmployee:1,completedHistoryWeeks:18,attendanceRowsMinimum:756,historicalApplicants:168,pipelineApplicants:5,documents:'Clearly watermarked synthetic PDFs',onboarding:'Incomplete fictional checklist; no fabricated completed contract',rfid:'Two fictional 10-digit card identifiers; no physical-reader claim',payroll:o.approvals?.payroll?'Generate/finalize via existing payroll services using explicitly approved fictional bases':'DRAFT period and compensation; approval required before generated/finalized payslips',leave:o.approvals?.leave?'Pending/approved/rejected synthetic cases using approved demonstration leave policy':'Blueprint prepared; leave policy approval required before records',retention:o.approvals?.retention?'Publish provided approved notice and protection review cases':'Lifecycle cases only; policy approval remains required',urls:{workspace:o.sagaAlias?'/saga':'/w/'+o.slug,login:o.sagaAlias?'/saga/login':'/w/'+o.slug+'/login'},provenance:'All persons, applications, attendance, pay and documents are fictional evaluation data; no evaluation-questionnaire responses are created.'}))};
if(!apply){console.log(JSON.stringify(plan,null,2));process.exit(0);}
assert(config.organizationNamesConfirmed===true,'Wait for explicit final-name confirmation');
assert(process.getuid?.()===0,'Run on EC2 with sudo and the protected evaluation environment');
assert(process.env.WORKPULSE_DEPLOYMENT==='aws-evaluation'&&process.env.VERCEL_ENV==='preview'&&process.env.WORKPULSE_DB_PROJECT_ID==='raspy-brook-05391578','Evaluation/email safeguards required');
const target=new URL(process.env.DATABASE_URL);assert(['ep-soft-river-biggpw3d.c-5.ap-southeast-1.aws.neon.tech','ep-soft-river-biggpw3d-pooler.c-5.ap-southeast-1.aws.neon.tech'].includes(target.hostname)&&target.pathname==='/workpulse_eval','Pinned evaluation database required');
require('tsx/cjs');const Module=require('module'),load=Module._load;Module._load=function(n,p,m){if(n==='server-only')return {};return load.call(this,n,p,m)};
const {prisma:db}=require('../src/lib/db/prisma.ts'),{Prisma}=require('@prisma/client'),{hash}=require('bcryptjs');
const {Temporal}=require('@js-temporal/polyfill');
const json=v=>JSON.parse(JSON.stringify(v)),day=s=>new Date(s+'T00:00:00Z'),shift=(s,n)=>Temporal.PlainDate.from(s).add({days:n}).toString();
const root='/var/lib/workpulse/evaluation-seeds';fs.mkdirSync(root,{recursive:true,mode:0o700});
const manifestPath=path.join(root,config.seedId+'.json'),accountsPath='/etc/workpulse/'+config.seedId+'-accounts.json';
const identityConfig={seedId:config.seedId,anchorDate:config.anchorDate,organizations:config.organizations.map(({name,slug,plan,timeZone,sagaAlias})=>({name,slug,plan,timeZone,sagaAlias:!!sagaAlias}))};
const fingerprint=crypto.createHash('sha256').update(JSON.stringify(identityConfig)).digest('hex');
let state=fs.existsSync(manifestPath)?JSON.parse(fs.readFileSync(manifestPath,'utf8')):{fingerprint,organizations:{},seedId:config.seedId,syntheticDataOnly:true};
assert(state.fingerprint===fingerprint,'Refuse to repurpose an existing seed run for different organizations');
const save=()=>fs.writeFileSync(manifestPath,JSON.stringify(state,null,2),{mode:0o600});
let accounts=fs.existsSync(accountsPath)?JSON.parse(fs.readFileSync(accountsPath,'utf8')):{seedId:config.seedId,syntheticDataOnly:true,organizations:{}};
function id(o,kind,key){return 'ev_'+crypto.createHash('sha256').update(config.seedId+'|'+o.slug+'|'+kind+'|'+key).digest('hex').slice(0,26);}
async function ensure(model,key,data){return db[model].upsert({where:{id:key},update:{},create:{id:key,...data}});}
async function credential(o,key,email){accounts.organizations[o.slug]||={};let c=accounts.organizations[o.slug][key];if(!c){c={email,password:crypto.randomBytes(30).toString('base64url')};accounts.organizations[o.slug][key]=c;fs.writeFileSync(accountsPath,JSON.stringify(accounts,null,2),{mode:0o600});}return {...c,passwordHash:await hash(c.password,12)};}
async function seedCore(o){
const oid=id(o,'organization','root'),existing=await db.organization.findUnique({where:{slug:o.slug},select:{id:true}});
assert(!existing||existing.id===oid,'Refuse to modify an organization not owned by this seed');
const stage=state.organizations[o.slug]||={stages:{}};if(stage.coreComplete)return;
const hrCred=await credential(o,'hr','hr.'+o.slug+'@evaluation.invalid');
const org=await ensure('organization',oid,{name:o.name,slug:o.slug,timeZone:o.timeZone,description:'SYNTHETIC EVALUATION DATA ONLY. Not actual organizational records. Seed '+config.seedId,contactEmail:hrCred.email,careersEnabled:false});
const hr=await ensure('user',id(o,'user','hr'),{organizationId:org.id,name:'Synthetic Evaluation HR Administrator',email:hrCred.email,passwordHash:hrCred.passwordHash,role:'HR_ADMIN'});
const platform=await db.platformAdministrator.findFirst({where:{disabledAt:null},select:{id:true}});assert(platform,'Provision Platform Administrator first');
await ensure('platformOrganizationAudit',id(o,'audit','provision'),{organizationId:org.id,actorAdministratorId:platform.id,action:'SYNTHETIC_EVALUATION_PROVISIONED'});
for(const tier of ['BASIC','PRO'])await db.subscriptionPlan.upsert({where:{tier},update:{},create:{tier,name:tier+' Evaluation',description:'Synthetic evaluation entitlement',active:true,advancedAnalytics:tier==='PRO',aiResumeParsing:tier==='PRO',gmailIntegration:true,customBranding:tier==='PRO'}});
await db.organizationSubscription.upsert({where:{organizationId:org.id},update:{},create:{organizationId:org.id,planTier:o.plan,status:'ACTIVE',source:'COMPLIMENTARY',startsAt:day(config.anchorDate),endsAt:day(shift(config.anchorDate,30))}});
const common={organizationId:org.id,department:'Synthetic Operations',employmentType:'Full-Time',location:'Fictional Evaluation Site',description:'SYNTHETIC EVALUATION VACANCY. No actual recruitment.',responsibilities:'Fictional evaluation tasks',qualifications:'Fictional qualification example',requirements:'Synthetic demonstration documents only',category:'NON_TEACHING'};
const historyJob=await ensure('job',id(o,'job','history'),{...common,title:'Historical Fictional Recruitment',slug:'synthetic-historical-recruitment',status:'CLOSED'});
const draftJob=await ensure('job',id(o,'job','open'),{...common,title:'Draft Fictional Recruitment',slug:'synthetic-draft-recruitment',status:'DRAFT'});
const group=await ensure('workScheduleGroup',id(o,'schedule','group'),{organizationId:org.id,scheduleKey:config.seedId,name:'Synthetic weekday schedule',description:'Fictional 08:00-17:00 schedule with unpaid lunch',createdById:hr.id});
const version=await ensure('workScheduleVersion',id(o,'schedule','version'),{scheduleGroupId:group.id,version:1,displayName:'Synthetic weekday schedule',lateGraceSeconds:300,createdById:hr.id});
for(let d=1;d<=7;d++){const sd=await ensure('workScheduleDay',id(o,'schedule-day',d),{scheduleVersionId:version.id,isoWeekday:d,isWorkday:d<=5,expectedStartSecond:d<=5?28800:null,expectedEndSecond:d<=5?61200:null});if(d<=5)await ensure('workScheduleBreak',id(o,'break',d),{scheduleDayId:sd.id,startSecond:43200,endSecond:46800,isPaid:false});}
const employees=[];
for(let n=0;n<people.length;n++){
const [first,last]=people[n],email='employee'+(n+1)+'.'+o.slug+'@evaluation.invalid',c=await credential(o,'employee'+(n+1),email);
const person=await ensure('employee',id(o,'employee',n),{organizationId:org.id,employeeNumber:'SYN-'+String(n+1).padStart(3,'0'),firstName:first,lastName:last+' (Synthetic)',email,phone:'0000000000',employeeStatus:'ACTIVE',createdById:hr.id});
const employment=await ensure('employmentRecord',id(o,'employment',n),{employeeId:person.id,jobTitle:n<3?'Fictional Program Specialist':'Fictional Administrative Assistant',department:n<3?'Synthetic Programs':'Synthetic Administration',employmentCategory:n<3?'TEACHING':'NON_TEACHING',employmentType:'Full-Time',employmentStatus:'REGULAR',hireDate:day('2024-01-01'),startDate:day('2024-01-01'),effectiveFrom:day('2024-01-01'),salary:'35000',payFrequency:'MONTHLY',createdById:hr.id});
const user=await ensure('user',id(o,'user',n),{organizationId:org.id,name:first+' '+last+' (Synthetic)',email,passwordHash:c.passwordHash,role:'EMPLOYEE'});
const account=await ensure('employeeAccount',id(o,'account',n),{organizationId:org.id,employeeId:person.id,userId:user.id,status:'ACTIVE',activatedAt:new Date(),createdById:hr.id});
await ensure('employeeAccountAudit',id(o,'account-audit',n),{organizationId:org.id,employeeAccountId:account.id,actorUserId:hr.id,action:'ACTIVATED',details:{source:'SYNTHETIC_EVALUATION',seedId:config.seedId}});
await ensure('employeeStatusHistory',id(o,'status',n),{employeeId:person.id,toStatus:'ACTIVE',changedById:hr.id,reason:'SYNTHETIC EVALUATION employee; not an organizational record'});
const assignment=await ensure('employeeScheduleAssignment',id(o,'assignment',n),{organizationId:org.id,employeeId:person.id,scheduleVersionId:version.id,effectiveFrom:day('2024-01-01'),createdById:hr.id});
const {createEmployeeCompensation}=require('../src/features/payroll/service.ts');
if(!await db.employeeCompensation.findFirst({where:{organizationId:org.id,employeeId:person.id}}))await createEmployeeCompensation({organizationId:org.id,actorUserId:hr.id,employeeId:person.id,compensationType:'MONTHLY',baseRate:'35000',payFrequency:'MONTHLY',currency:'PHP',effectiveFrom:'2024-01-01'},db);
const compensation=await db.employeeCompensation.findFirstOrThrow({where:{organizationId:org.id,employeeId:person.id}});
if(compensation.overtimePayPerHour===null)await db.employeeCompensation.update({where:{id:compensation.id},data:{overtimePayPerHour:'180',undertimeDeductionPerHour:'100',lateDeductionPerMinute:'1',absenceDeductionPerDay:'1000'}});
employees.push({person,employment,user,assignment});
}
const date=Temporal.PlainDate.from(config.anchorDate),monday=date.subtract({days:date.dayOfWeek-1}).toString(),rows=[];
const {instantForLocalSecond}=require('../src/features/attendance/domain.ts');
for(let week=-18;week<=0;week++)for(let n=0;n<employees.length;n++)for(let d=0;d<7;d++){
const e=employees[n],date=shift(monday,week*7+d);if(date>=config.anchorDate)continue;
const rest=d>=5,absent=!rest&&week>=-4&&(n*5+d)<(week%2===0?6:3);
rows.push({id:id(o,'attendance',week+':'+n+':'+d),organizationId:org.id,employeeId:e.person.id,employmentRecordId:e.employment.id,scheduleAssignmentId:e.assignment.id,attendanceDate:day(date),timeZoneSnapshot:o.timeZone,attendanceStatus:rest?'REST_DAY':absent?'ABSENT':'PRESENT',firstTimeIn:rest||absent?null:instantForLocalSecond(date,28800,o.timeZone),lastTimeOut:rest||absent?null:instantForLocalSecond(date,61200,o.timeZone),workedSeconds:rest||absent?0:28800,lateSeconds:0,undertimeSeconds:0,overtimeSeconds:0,finalizedAt:new Date(),lastCalculatedAt:new Date(),remarks:'SYNTHETIC EVALUATION historical observation; not a physical RFID event'});
}
for(let i=0;i<rows.length;i+=100)await db.dailyAttendanceRecord.createMany({data:rows.slice(i,i+100),skipDuplicates:true});
const applications=[];
for(let week=-18;week<0;week++)for(let k=0;k<(week>=-4?(week%2===0?6:8):10);k++){
const key=week+':'+k,person=await ensure('applicant',id(o,'applicant',key),{firstName:['Lena','Owen','Sofia','Kai','Mila','Leon'][k%6],lastName:'Fictional Candidate',email:'applicant.'+o.slug+'.'+(-week)+'.'+k+'@evaluation.invalid',phone:'0000000000'});
applications.push(await ensure('application',id(o,'application',key),{jobId:historyJob.id,applicantId:person.id,status:k%3===0?'REJECTED':k%3===1?'WITHDRAWN':'APPLIED',coverLetter:'SYNTHETIC EVALUATION APPLICATION. No actual person, response or consent claim.',appliedAt:new Date(shift(monday,week*7+1)+'T04:00:00Z'),archivedAt:k===0?new Date():null}));
}
for(let k=0;k<5;k++){
const a=await ensure('applicant',id(o,'pipeline-person',k),{firstName:['Aria','Finn','Zara','Leo','Nina'][k],lastName:'Fictional Pipeline',email:'pipeline.'+o.slug+'.'+k+'@evaluation.invalid',phone:'0000000000'});
const application=await ensure('application',id(o,'pipeline-app',k),{jobId:draftJob.id,applicantId:a.id,status:['APPLIED','SCREENING','SHORTLISTED','INTERVIEW','OFFER'][k],coverLetter:'SYNTHETIC EVALUATION CASE. Pipeline state is a fictional scenario, not an evaluator response or actual hiring decision.'});
if(k===0||k===3){const docId=id(o,'document',k);if(!await db.document.findUnique({where:{id:docId}})){const {PDFDocument}=require('pdf-lib'),pdf=await PDFDocument.create(),page=pdf.addPage();page.drawText('SYNTHETIC EVALUATION ONLY',{x:45,y:760,size:20});page.drawText(a.firstName+' '+a.lastName,{x:45,y:710,size:16});page.drawText('Fictional qualifications. Not an actual applicant or official document.',{x:45,y:670,size:10});const bytes=Buffer.from(await pdf.save()),stored=await require('../src/lib/storage/localStorage.ts').fileSystemStorageProvider.upload(bytes,'SYNTHETIC-RESUME.pdf','application/pdf',org.id);await ensure('document',docId,{applicantId:a.id,applicationId:application.id,fileName:'SYNTHETIC-RESUME.pdf',fileType:'application/pdf',fileSize:bytes.length,storageKey:stored.storageKey});}}
if(k===4){const onboarding=await ensure('onboardingProcess',id(o,'onboarding','root'),{applicationId:application.id,status:'IN_PROGRESS',startDate:day(config.anchorDate),notes:'SYNTHETIC checklist only. No completed contract or real approval is asserted.'});for(let t=0;t<2;t++)await ensure('onboardingTask',id(o,'onboarding-task',t),{onboardingProcessId:onboarding.id,title:t?'Fictional equipment orientation':'Review synthetic onboarding document',type:t?'ORIENTATION':'DOCUMENT',status:'PENDING',isRequired:true});}
}
const legacyPerson=await ensure('applicant',id(o,'legacy-applicant','overdue'),{firstName:'Jordan',lastName:'Fictional Retention Case',email:'retention.'+o.slug+'@evaluation.invalid',phone:'0000000000'});
const legacyApplication=await ensure('application',id(o,'legacy-application','overdue'),{jobId:historyJob.id,applicantId:legacyPerson.id,status:'REJECTED',coverLetter:'SYNTHETIC EVALUATION legacy retention case. No notice acknowledgment or consent is asserted.',appliedAt:day('2021-01-01')});
await ensure('applicationStatusHistory',id(o,'legacy-status','rejected'),{applicationId:legacyApplication.id,fromStatus:'APPLIED',toStatus:'REJECTED',changedById:hr.id,createdAt:day('2021-02-01')});
const separated=await ensure('employee',id(o,'employee','separated'),{organizationId:org.id,employeeNumber:'SYN-SEP-001',firstName:'Riley',lastName:'Former Worker (Synthetic)',email:'separated.'+o.slug+'@evaluation.invalid',phone:'0000000000',employeeStatus:'ACTIVE',createdById:hr.id});
if(!await db.employmentRecord.findFirst({where:{employeeId:separated.id}}))await ensure('employmentRecord',id(o,'employment','separated'),{employeeId:separated.id,jobTitle:'Fictional Former Assistant',department:'Synthetic Administration',employmentCategory:'NON_TEACHING',employmentType:'Full-Time',employmentStatus:'REGULAR',hireDate:day('2020-01-01'),startDate:day('2020-01-01'),effectiveFrom:day('2020-01-01'),effectiveTo:day('2024-06-30'),salary:'35000',payFrequency:'MONTHLY',createdById:hr.id});
await db.employee.update({where:{id:separated.id},data:{employeeStatus:'SEPARATED'}});
await ensure('employeeStatusHistory',id(o,'status','separated'),{employeeId:separated.id,fromStatus:'ACTIVE',toStatus:'SEPARATED',changedById:hr.id,createdAt:day('2024-07-01'),reason:'SYNTHETIC historical lifecycle case; no actual organizational separation'});
const {createRfidService}=require('../src/features/attendance/rfid-service.ts'),rfid=createRfidService(db,process.env.RFID_CARD_SECRET);
for(let n=0;n<2;n++){const cardNumber='910000000'+(n+1);if(!await db.rfidCard.findFirst({where:{organizationId:org.id,employeeId:employees[n].person.id,deactivatedAt:null}}))await rfid.enroll({organizationId:org.id,actorUserId:hr.id},{employeeId:employees[n].person.id,cardNumber,expectedCardId:null});accounts.organizations[o.slug]['employee'+(n+1)].syntheticRfidCard=cardNumber;}
fs.writeFileSync(accountsPath,JSON.stringify(accounts,null,2),{mode:0o600});
const month=Temporal.PlainDate.from(config.anchorDate).with({day:1}).subtract({months:1}),start=month.toString(),end=month.add({months:1}).subtract({days:1}).toString();
const {createPayrollPeriod}=require('../src/features/payroll/service.ts'),periodName='SYNTHETIC '+config.seedId+' '+start;
let period=await db.payrollPeriod.findFirst({where:{organizationId:org.id,name:periodName}});if(!period)period=await createPayrollPeriod({organizationId:org.id,actorUserId:hr.id,name:periodName,periodStart:start,periodEnd:end,payDate:end},db);
stage.coreComplete=true;stage.organizationId=org.id;stage.hrId=hr.id;stage.employeeIds=employees.map(x=>x.person.id);stage.employeeUserIds=employees.map(x=>x.user.id);stage.payrollPeriodId=period.id;stage.payrollStart=start;stage.documentIds=[id(o,'document',0),id(o,'document',3)];stage.closedApplicationId=legacyApplication.id;stage.separatedEmployeeId=separated.id;stage.monday=monday;save();
}
async function approvedStages(o){
const s=state.organizations[o.slug],scope={organizationId:s.organizationId,actorUserId:s.hrId},actor={organizationId:s.organizationId,userId:s.hrId,role:'HR_ADMIN',email:'hr.'+o.slug+'@evaluation.invalid',name:'Synthetic Evaluation HR'};
for(const kind of ['retention','leave','payroll']){
const approval=o.approvals?.[kind];if(!approval)continue;
const digest=crypto.createHash('sha256').update(JSON.stringify(approval)).digest('hex');
if(s.stages[kind]){assert(s.stages[kind]===digest,'Use the application UI for later changes to approved '+kind+' policy');continue;}
if(kind==='retention'){
assert(typeof approval.noticeBody==='string'&&approval.noticeBody.length>=100&&approval.noticeVersion&&approval.periods,'Supply the approved organization notice, version and periods');
const service=require('../src/features/retention/service.ts'),current=await db.retentionPolicy.findUnique({where:{organizationId:s.organizationId}});
assert(!current,'Use the HR UI if a retention policy already exists');
await service.savePolicy(actor,{expectedVersion:0,noticeVersion:approval.noticeVersion,noticeBody:approval.noticeBody,periods:approval.periods,approvalReference:approval.reference,approved:true});
for(const [targetType,targetId] of [['APPLICATION',s.closedApplicationId],['EMPLOYEE',s.employeeIds[0]]])await service.recordReview(actor,{targetType,targetId,action:'PROTECTION_UPDATED',reason:'SYNTHETIC preservation scenario authorized for evaluation: '+approval.reference,legalHold:true,mandatoryPreservation:true,expectedEventId:''});
}
if(kind==='leave'){
const type=await ensure('leaveType',id(o,'leave-type','personal'),{organizationId:s.organizationId,code:'EVAL_PERSONAL',name:'Synthetic Demonstration Personal Leave',description:'Fictional policy for approved evaluation only',isActive:true,isPaid:true,countingMode:'CALENDAR_DAYS',balanceTracked:false,allowsRetrospectiveFiling:true,requestCategoryOptions:[],attestationRules:[],documentRules:[],policyReference:approval.reference});
const {submitLeaveRequest,reviewLeaveRequest}=require('../src/features/leave/service.ts');
for(let n=0;n<3;n++){const from=shift(config.anchorDate,7+n*3),reason='SYNTHETIC '+config.seedId+' leave case '+n;let request=await db.leaveRequest.findFirst({where:{organizationId:s.organizationId,employeeId:s.employeeIds[n],reason}});if(!request)request=await db.$transaction(tx=>submitLeaveRequest({...scope,employeeId:s.employeeIds[n],leaveTypeId:type.id,from,to:from,reason},tx),{timeout:60000});if(n&&request.status!=='APPROVED'&&request.status!=='REJECTED')await db.$transaction(tx=>reviewLeaveRequest({...scope,requestId:request.id,decision:n===1?'APPROVE':'REJECT',remarks:'SYNTHETIC scenario decision under '+approval.reference},tx),{timeout:60000});}
}
if(kind==='payroll'){
const {statutoryPayloadFromForm}=require('../src/features/payroll/setup-form.ts'),{savePayrollTaxOpening,savePayrollStatutoryInput}=require('../src/features/payroll/statutory-inputs.ts');
const period=await db.payrollPeriod.findUniqueOrThrow({where:{id:s.payrollPeriodId}});assert(period.status==='DRAFT','Use payroll UI for non-draft seeded periods');
for(const employeeId of s.employeeIds){const f=new FormData();for(const k of ['profileReviewed','historyReviewed','earningsReviewed'])f.set(k,'CONFIRMED');for(const k of ['monthlySssRemuneration','monthlyPhilHealthBasic','monthlyPagIbigFundSalary'])f.set(k,'35000');for(const a of ['SSS','PHILHEALTH','PAGIBIG'])f.set('coverage.'+a,'MANDATORY');for(const k of ['late','absence','undertime'])f.set('treatment.'+k,'NET_DEDUCTION');f.set('agencyBasisReference',approval.reference);f.set('unionDues','0');f.set('unionReference','SYNTHETIC ZERO UNION DUES');f.set('additionalEarnings','[]');f.set('otherNetDeductions','[]');
await savePayrollTaxOpening({...scope,employeeId,openingPayDate:s.payrollStart,evidenceReference:'SYNTHETIC ONLY: '+approval.reference,balances:{riceExemptUsedThisMonth:'0',laundryExemptUsedThisMonth:'0',clothingExemptUsedThisYear:'0',otherBenefitsGrossPaidYtd:'0',taxableCompensationYtd:'0',withholdingTaxYtd:'0'}},db);
await savePayrollStatutoryInput({...scope,employeeId,payrollPeriodId:s.payrollPeriodId,evidenceReference:'SYNTHETIC ONLY: '+approval.reference,payload:statutoryPayloadFromForm(f,s.hrId)},db);
}
await require('../src/features/payroll/service.ts').generatePayroll({...scope,payrollPeriodId:s.payrollPeriodId},db);
await require('../src/features/payroll/review.ts').movePayrollPeriodToReview({...scope,payrollPeriodId:s.payrollPeriodId},db);
if(approval.finalizeSynthetic===true)await require('../src/features/payroll/review.ts').finalizePayrollPeriod({...scope,payrollPeriodId:s.payrollPeriodId,confirmation:'FINALIZE'},db);
}
s.stages[kind]=digest;save();
}
}
(async()=>{
const [i]=await db.$queryRawUnsafe("SELECT current_database() AS database,current_setting('neon.branch_id',true) AS branch,current_setting('neon.endpoint_id',true) AS endpoint");
assert(i.database==='workpulse_eval'&&i.branch==='br-dawn-grass-biw90lew'&&i.endpoint==='ep-soft-river-biggpw3d','Live evaluation database mismatch');
for(const o of config.organizations){await seedCore(o);await approvedStages(o);}
console.log(JSON.stringify({seedId:config.seedId,syntheticDataOnly:true,completedOrganizations:Object.keys(state.organizations),manifestPath,accountsPath,passwordsPrinted:false,outboundEmailEnabled:false,approvalStages:Object.fromEntries(config.organizations.map(o=>[o.slug,Object.keys(state.organizations[o.slug].stages)]))},null,2));
})().catch(e=>{console.error('Evaluation seed stopped safely ('+(e.code||e.name)+'); credentials are never printed.');console.error('No production target is supported. Preserve the manifest and rerun the same confirmed config to resume.');process.exitCode=1}).finally(()=>db.$disconnect());