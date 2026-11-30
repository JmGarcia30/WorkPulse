import assert from 'node:assert/strict';
import { forecastWeekly, recommend, shiftDate, type WeeklyObservation } from '../src/features/analytics/forecast';
let checks = 0;
function check(name: string, run: () => void) { run(); checks++; console.log('PASS ' + name); }
const next = '2026-11-30';
const series = (values: number[], records = 20): WeeklyObservation[] => values.map((value, i) => ({ from: shiftDate(next, (i - values.length) * 7), value, records }));
const stable = Array(16).fill(90) as number[];
check('constant attendance forecasts and zero backtest errors', () => {
 const f = forecastWeekly(series(stable), 'attendance', next);
 assert.equal(f.status, 'ready'); assert.equal(f.prediction, 90);
 assert.equal(f.evaluation?.mae, 0); assert.equal(f.evaluation?.rmse, 0); assert.equal(f.evaluation?.folds.length, 4);
 assert.equal(f.nextTo, '2026-12-06'); assert.equal(f.comparison?.previousFrom, '2026-10-05');
});
check('known rolling-origin MAE and baseline; no lookahead', () => {
 const f = forecastWeekly(series(Array.from({length: 16}, (_, i) => i + 1)), 'recruitment', next);
 assert.equal(f.prediction, 14.5); assert.equal(f.evaluation?.mae, 2.5); assert.equal(f.evaluation?.rmse, 2.5);
 assert.equal(f.evaluation?.baselineMae, 1); assert.equal(f.evaluation?.folds[0].predicted, 10.5);
 assert.deepEqual(recommend([f]), []);
});
check('insufficient lengths, nulls, missing weeks and nonfinite values rejected', () => {
 for (const history of [[], series(stable).slice(-11), series(stable).map((x,i)=>i===8?{...x,value:null}:x),
 series(stable).filter((_,i)=>i!==12), series(stable).map((x,i)=>i===10?{...x,value:NaN}:x),
 series(stable).map((x,i)=>i===10?{...x,value:Infinity}:x), series(stable).reverse()]) {
  const f = forecastWeekly(history, 'attendance', next); assert.equal(f.status, 'insufficient'); assert.equal(f.prediction, null);
  assert.deepEqual(recommend([f]), []);
 }
});
check('attendance rate and minimum support boundaries', () => {
 for (const values of [Array(12).fill(-1), Array(12).fill(101)]) assert.equal(forecastWeekly(series(values),'attendance',next).status,'insufficient');
 assert.equal(forecastWeekly(series(stable,9),'attendance',next).status,'insufficient');
 assert.equal(forecastWeekly(series(Array(12).fill(0),10),'attendance',next).prediction,0);
 assert.equal(forecastWeekly(series(Array(12).fill(100),10),'attendance',next).prediction,100);
});
check('recruitment sparse and all-zero history not fabricated', () => {
 for (const values of [Array(16).fill(0), [...Array(15).fill(0),12]]) {
 const history=series(values).map(x=>({...x,records:x.value!}));
 assert.equal(forecastWeekly(history,'recruitment',next).status,'insufficient');
 }
 const f=forecastWeekly(series(Array(16).fill(2),2),'recruitment',next); assert.equal(f.prediction,2);
});
check('verified sustained decline produces review-only attendance response', () => {
 const f=forecastWeekly(series([...Array(8).fill(95),...Array(8).fill(85)]),'attendance',next);
 // Compare prior four vs latest four within the last 12.
 const declining=forecastWeekly(series([...Array(8).fill(95),...Array(4).fill(90),...Array(4).fill(85)]),'attendance',next);
 assert.deepEqual(recommend([f]), []);
 // Step change has baseline outperforming moving average, so recommendations must be suppressed.
 assert.deepEqual(recommend([declining]), []);
 assert(f.status === 'ready');
 const eligible={...f, comparison:{...f.comparison!, previous:95,current:85,change:-10}, prediction:85};
 const rec=recommend([eligible]); assert.equal(rec.length,1); assert.match(rec[0].action,/Review team schedule/);
 assert.match(rec[0].evidence,/Threshold/);
 assert.deepEqual(recommend([{...eligible,evaluation:{...eligible.evaluation!,competitive:false}}]),[]);
 assert.deepEqual(recommend([{...eligible,comparison:{...eligible.comparison!,change:-2}}]),[]);
});
check('recruitment action directions and weak-signal suppression', () => {
 const f=forecastWeekly(series(Array(16).fill(10),10),'recruitment',next);
 assert(f.status === 'ready');
 for(const change of [-4,4]) {
 const rec=recommend([{...f,comparison:{...f.comparison!,previous:10,current:10+change,change},prediction:10+change}]);
 assert.equal(rec.length,1); assert.match(rec[0].action,change>0?/screening/:/visibility/);
 }
 assert.deepEqual(recommend([{...f,comparison:{...f.comparison!,change:4},prediction:9}]),[]);
 assert.deepEqual(recommend([f]),[]);
});
check('calendar year and leap-day arithmetic', () => {
 assert.equal(shiftDate('2026-12-28',6),'2027-01-03'); assert.equal(shiftDate('2024-02-26',6),'2024-03-03');
});
check('observed noisy trends produce recommendations through the complete model', () => {
 const attendance=forecastWeekly(series([...Array(12).fill(100),80,90,80,90]),'attendance',next);
 assert.equal(attendance.evaluation?.mae,10); assert.equal(attendance.evaluation?.baselineMae,12.5);
 assert.equal(recommend([attendance]).length,1);
 for (const values of [[...Array(12).fill(10),14,12,14,12],[...Array(12).fill(10),6,8,6,8]]) {
  const history=series(values).map(week=>({...week,records:week.value!}));
  const f=forecastWeekly(history,'recruitment',next);
  assert.equal(f.evaluation?.mae,2); assert.equal(f.evaluation?.baselineMae,2.5); assert.equal(recommend([f]).length,1);
 }
});
check('held-out and future values never influence an earlier backtest prediction', () => {
 const history=series(Array.from({length:16},(_,i)=>i+1));
 const original=forecastWeekly(history,'recruitment',next);
 const modified=forecastWeekly(history.map((week,i)=>i>=12?{...week,value:500+i,records:500+i}:week),'recruitment',next);
 assert.equal(original.evaluation?.folds[0].predicted,10.5);
 assert.equal(modified.evaluation?.folds[0].predicted,original.evaluation?.folds[0].predicted);
 assert.notEqual(modified.evaluation?.folds[0].actual,original.evaluation?.folds[0].actual);
 assert.notEqual(modified.prediction,original.prediction,'predictions respond to actual history');
});
check('unknown recruitment weeks are never converted into zero observations', () => {
 const history=series(Array(16).fill(3),3).map((week,i)=>i===10?{...week,value:null,records:0}:week);
 const f=forecastWeekly(history,'recruitment',next);
 assert.equal(f.status,'insufficient');assert.equal(f.prediction,null);assert.deepEqual(recommend([f]),[]);
});
console.log('Predictive model tests passed: '+checks+' groups.');
