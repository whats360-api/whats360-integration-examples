const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(process.argv[2] || 'sheets-row-queue.gs', 'utf8');
const header = ['record_id','recipient_digits','consent','message','ready'];
const row = (id='r1', consent='YES', ready='YES') => [id,'201234567890',consent,'Hello & مرحبا',ready];
const cfg = {spreadsheetId:'TEST_ONLY',sheetName:'Whats360Queue',dryRun:false,maxRecords:500};
function harness(rows=[header,row()], options={}) {
  const data = {WHATS360_TOKEN:'FAKE_ONLY&',WHATS360_INSTANCE_ID:'FAKE_DEVICE'};
  let calls=0, locked=false, writes=0, released=0;
  const props = {
    getProperty:k=>data[k] ?? null,
    getProperties:()=>({...data}),
    setProperty:(k,v)=>{writes++; if(options.failWrite===writes) throw Error('write failed'); data[k]=v; return props;},
  };
  const lock={tryLock:()=>{if(options.busy || locked)return false;locked=true;return true;},releaseLock:()=>{locked=false;released++;}};
  const context={LockService:{getScriptLock:()=>lock},PropertiesService:{getScriptProperties:()=>props},SpreadsheetApp:{openById:()=>({getSheetByName:()=>({getDataRange:()=>({getDisplayValues:()=>rows})})})},UrlFetchApp:{fetch:(url,opts)=>{calls++; assert.equal(opts.followRedirects,false); assert.equal(opts.muteHttpExceptions,true); assert.match(url,/token=FAKE_ONLY%26/); assert.match(url,/msg=Hello%20%26%20/); if(options.duringFetch)options.duringFetch(run); if(options.timeout)throw Error('sensitive URL'); return {getResponseCode:()=>options.status||200};}}};
  vm.createContext(context);vm.runInContext(source,context);
  function run(overrides={}) {return context.processWhats360QueueWithConfig_({...cfg,...overrides});}
  return {run,data,rows,calls:()=>calls,released:()=>released};
}
let n=0;function test(name,fn){fn();console.log('PASS '+name);n++;}
test('dry run sends nothing and writes no ledger',()=>{const h=harness();assert.equal(h.run({dryRun:true}).state,'DRY_RUN');assert.equal(h.calls(),0);assert.equal(Object.keys(h.data).length,2);});
test('consent required',()=>{const h=harness([header,row('r1','NO')]);assert.equal(h.run().state,'NO_ELIGIBLE_ROWS');assert.equal(h.calls(),0);});
test('ready required',()=>{const h=harness([header,row('r1','YES','NO')]);assert.equal(h.run().state,'NO_ELIGIBLE_ROWS');});
test('200 held, never treated as delivery; rerun skips',()=>{const h=harness();assert.equal(h.run().state,'HTTP_UNCONFIRMED_HOLD');assert.equal(h.run().state,'NO_ELIGIBLE_ROWS');assert.equal(h.calls(),1);});
test('500 held without retry',()=>{const h=harness(undefined,{status:500});assert.equal(h.run().httpStatus,500);h.run();assert.equal(h.calls(),1);});
test('timeout becomes unknown hold',()=>{const h=harness(undefined,{timeout:true});assert.equal(h.run().state,'UNKNOWN_HOLD');h.run();assert.equal(h.calls(),1);});
test('reservation write failure prevents send',()=>{const h=harness(undefined,{failWrite:1});assert.throws(()=>h.run(),/write failed/);assert.equal(h.calls(),0);assert.equal(h.released(),1);});
test('crash after HTTP before final ledger update stays blocked',()=>{const h=harness(undefined,{failWrite:2});assert.throws(()=>h.run(),/write failed/);h.run();assert.equal(h.calls(),1);assert.match(h.data['W360_ROW_V1:TEST_ONLY:r1'],/RESERVED/);});
test('timeout plus failed hold write retains reservation',()=>{const h=harness(undefined,{timeout:true,failWrite:2});assert.throws(()=>h.run());h.run();assert.equal(h.calls(),1);});
test('overlap cannot acquire lock',()=>{const h=harness(undefined,{duringFetch:run=>assert.equal(run().state,'BUSY')});h.run();assert.equal(h.calls(),1);});
test('duplicate record IDs reject whole batch before send',()=>{const h=harness([header,row(),row()]);assert.throws(()=>h.run(),/unique stable/);assert.equal(h.calls(),0);});
test('edited data with same ID still blocked',()=>{const h=harness();h.run();h.rows[1][3]='changed';h.run();assert.equal(h.calls(),1);});
test('one attempt per execution; next fresh ID on later run',()=>{const h=harness([header,row('a'),row('b')]);h.run();assert.equal(h.calls(),1);h.rows.reverse();h.rows.splice(h.rows.indexOf(header),1);h.rows.unshift(header);h.run();assert.equal(h.calls(),2);h.run();assert.equal(h.calls(),2);});
test('ledger cap stops new sends',()=>{const h=harness();h.data['W360_ROW_V1:OTHER:a']='{}';assert.throws(()=>h.run({maxRecords:1}),/Ledger limit/);assert.equal(h.calls(),0);});
test('bad recipient and header fail closed',()=>{const h=harness();h.rows[1][1]='REPLACE_WITH_NUMBER';assert.throws(()=>h.run(),/invalid recipient/);h.rows[0]=[];assert.throws(()=>h.run(),/header/);assert.equal(h.calls(),0);});
console.log(n+' mock checks passed. No network requests or Google services used.');
