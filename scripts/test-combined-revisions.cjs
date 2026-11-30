/* eslint-disable @typescript-eslint/no-require-imports -- Orchestrates only isolated local revision verification. */
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),directory=path.join(root,'docs/combined-revisions');
assert.equal(root.replaceAll('\\','/').toLowerCase(),'g:/capstone/workpulse-combined');
fs.mkdirSync(directory,{recursive:true});fs.mkdirSync(path.join(root,'.combined-local'),{recursive:true});
const git=args=>cp.execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const retention='49bee1bdb89be441dee4da768869e489953f6cc2',analytics=git(['rev-parse','revision/predictive-prescriptive-analytics']);
assert.equal(git(['branch','--show-current']),'revision/combined-capstone-revisions');
cp.execFileSync('git',['merge-base','--is-ancestor',retention,'HEAD'],{cwd:root});
assert.equal(git(['merge-base',retention,analytics]),'a262ebaa8234980ba7f7f02e05000fb21f18883b');
cp.execFileSync('git',['diff','--exit-code',retention,'--','prisma/schema.prisma','prisma/migrations'],{cwd:root});
const summary={retentionCommit:retention,analyticsCommit:analytics,baseCommit:git(['merge-base',retention,analytics]),productionAccessed:false,results:[]};
const save=()=>fs.writeFileSync(path.join(directory,'verification.json'),JSON.stringify({...summary,checkedAt:new Date().toISOString()},null,2)+'\n');
const env={...process.env,DATABASE_URL:'postgresql://forecast:local-only@127.0.0.1:55439/workpulse_predictive_disposable',DIRECT_URL:'postgresql://forecast:local-only@127.0.0.1:55439/workpulse_predictive_disposable',NODE_ENV:'test',NEXT_TELEMETRY_DISABLED:'1'};
for(const key of ['VERCEL','VERCEL_ENV','VERCEL_URL'])delete env[key];
async function command(name,args,extra={}){
 const result=await new Promise((resolve,reject)=>{const p=cp.spawn(process.execPath,args,{cwd:root,env:{...env,...extra},windowsHide:true,stdio:['ignore','pipe','pipe']});let output='';
 p.stdout.on('data',d=>output+=d);p.stderr.on('data',d=>output+=d);p.on('error',reject);p.on('close',code=>resolve({code,output}));});
 fs.writeFileSync(path.join(directory,name+'.log'),result.output);
 summary.results.push({name,passed:result.code===0,exitCode:result.code});save();console.log(name+': '+(result.code===0?'PASS':'FAIL'));
 if(result.code!==0)throw Error(name+' failed\n'+result.output.slice(-7000));
}
function check(value,name){assert(value,name);summary.results.push({name,passed:true});save();console.log('PASS '+name);}
async function main(){
 check(true,'retention ancestor present; revisions share expected base; retention schema/migrations unchanged');
 await command('analytics-combined',['scripts/test-predictive-local.cjs'],{COMBINED_REVISION_VERIFY:'1'});
 const analyticsResult=JSON.parse(fs.readFileSync(path.join(root,'docs/predictive-analytics/verification.json')));
 check(analyticsResult.results.every(r=>r.passed)&&analyticsResult.results.some(r=>r.name==='all predictive verification completed'),'combined analytics, cross-feature safeguards, regressions and browser checks complete');
 await command('retention-combined',['scripts/test-retention-local.cjs'],{RETENTION_BROWSER:'1'});
 for(const name of ['integration-results','browser-results','payroll-ess-results']){
 const result=JSON.parse(fs.readFileSync(path.join(root,'docs/retention/'+name+'.json')));
 check(result.passed,'retention '+name+' complete on combined implementation');
 }
 await command('recruitment-functional',['scripts/test-hiring-functional-fixes.cjs']);
 await command('candidate-security',['scripts/test-hiring-candidate-security.cjs'],{NODE_ENV:'production'});
 await command('hiring-policy',['scripts/test-hiring-policy.cjs']);
 await command('payroll-bir',['node_modules/tsx/dist/cli.mjs','--test','scripts/test-payroll-bir.ts']);
 await command('ess-roles',['node_modules/tsx/dist/cli.mjs','scripts/test-ess-return-rbac.ts']);
 await command('combined-lint',['node_modules/eslint/bin/eslint.js','src/features/analytics','src/features/retention','src/app/(dashboard)/dashboard/analytics/page.tsx','src/app/(dashboard)/dashboard/settings/retention/page.tsx','src/app/(dashboard)/dashboard/organization/page.tsx','src/app/api/reports/analytics/route.ts','src/app/careers/[organizationSlug]/[jobSlug]/apply/page.tsx','src/app/careers/[organizationSlug]/privacy/page.tsx','src/components/careers/ApplicationForm.tsx','src/components/layout/DashboardSidebarNav.tsx','src/features/careers/actions.ts','src/lib/db/prisma.ts','scripts/test-predictive-model.ts','scripts/test-predictive-local.cjs','scripts/test-predictive-browser.cjs','scripts/test-retention-local.cjs','scripts/test-retention-browser.cjs','scripts/test-hiring-functional-fixes.cjs','scripts/test-hiring-candidate-security.cjs','scripts/workflow-ui-fixture.tsx','scripts/test-combined-revisions.cjs']);
 const baseline=JSON.parse(fs.readFileSync('G:/CAPSTONE/WorkPulse-retention/.analytics-local/original-source-before.json'));
 const crypto=require('node:crypto'),changed=baseline.filter(file=>!fs.existsSync(path.join('G:/CAPSTONE/WorkPulse',file.path))||crypto.createHash('sha256').update(fs.readFileSync(path.join('G:/CAPSTONE/WorkPulse',file.path))).digest('hex')!==file.hash);
 check(changed.length===0,'original WorkPulse working-file hashes unchanged ('+baseline.length+' files)');
 check(git(['rev-parse','revision/data-retention-review'])===retention&&git(['rev-parse','revision/predictive-prescriptive-analytics'])===analytics,'original revision branch tips preserved');
 check(true,'all combined revision verification completed');
}
main().catch(error=>{console.error(error.message);summary.results.push({name:'verification failure',passed:false,error:error.message});save();process.exitCode=1;});
