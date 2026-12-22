#!/usr/bin/env bash
# The package rules live twice (pwa/packs.js for screens, brain/packs.py for the server): both must read the sample mails the same way.
set -euo pipefail
cd "$(dirname "$0")/.."
node - <<'JS'
global.window=global;global.localStorage={getItem:()=>null,setItem(){}};
const P=require('./pwa/packs.js'),F=require('./tools/packs_fixture.json'),A=require('assert');
const L=P.parse(F.mails,F.now),row=L=>L.map(p=>[p.ids.find(i=>i.startsWith('PO-'))||p.id,p.st,p.place,p.addr,p.shelf,p.shop]);
A.deepStrictEqual(row(L),F.want);A.strictEqual(L[0].since,1797854319000);A.strictEqual(P.parse(F.mails,F.now,{RS1111111111Y:F.now}).length,F.want.length-1);
for(const q of['תזכיר לי לאסוף את החבילה','כמה עולה משלוח','איפה הטלפון שלי','תוסיף משימה חבילה'])A.strictEqual(P.handle(q),null,q);
const dn=t=>P.parse([F.mails.find(m=>m.txt.includes('ממתין במכולת')),{from:'x',sub:'',txt:t,at:F.now-1}],F.now).length;
A.strictEqual(dn('המשלוח RS1111111111Y נאסף'),0);A.strictEqual(dn('תודה שאספת את המשלוח RS1111111111Y'),0);A.strictEqual(dn('משלוח RS1111111111Y עדיין לא נאסף'),1);
/* the whole path with a fake bridge: a new one (gives txt) and an old one (does not) */
(async()=>{for(const old of[0,1]){delete require.cache[require.resolve('./pwa/packs.js')];const P=require('./pwa/packs.js');let calls=0;const mem={},sent=[];
 P.init({ok:()=>true,no:()=>'',mem:()=>mem,save(){},sim:(k,o)=>sent.push(o.list),home:()=>'קבוצת יבנה',gcall:async(op,o)=>{if(op==='drive'){if(old)return{error:'unknown op'};A.strictEqual(o.to,'הדקל 5 חיפה');return{ok:1,min:95}}calls++;if(!old)return{mail:F.mails};
  const m=F.mails.filter(m=>o.full||(m.from==='Israel Post'&&m.txt.includes(o.q.match(/"([^"]+)"/)[1])));return{mail:m.map(({txt,...r})=>({...r,snip:'x'}))}}});
 const D=Date.now;Date.now=()=>F.now+old*7e6;const r=await P.handle('איפה החבילה שלי?').p;console.log(old?'old bridge:':'new bridge:',r);
 await new Promise(r=>setTimeout(r,20));if(!old){A.strictEqual(sent[sent.length-1][0].min,95);A.ok((await P.handle('איפה החבילה שלי?').p).includes('95 דקות נסיעה מקבוצת יבנה'))}
 A.ok(r.includes(old?'מחכה לך לאיסוף':'מחכה לך במכולת הדוגמה, הדקל 5 חיפה, 95 דקות נסיעה מקבוצת יבנה. המספר שלה: ג 1234'));
 if(!old){P.sms([{t:'משלוח RS1111111111Y עדיין לא נאסף',from:'',at:F.now-9}]);A.strictEqual(P.now().filter(p=>p.st==='wait').length,1);
  P.sms([{t:'תודה שאספת את המשלוח RS1111111111Y בדואר ישראל',from:'',at:F.now-5}]);A.strictEqual(P.now().filter(p=>p.st==='wait').length,0);A.ok(mem.packDone.RS1111111111Y)}
 A.ok(P.handle('אספתי את החבילות').say);A.strictEqual(P.now().filter(p=>p.st==='wait').length,0);A.strictEqual(sent.pop().length,0);Date.now=D}
 process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
JS
python3 - <<'PY'
import json,sys
sys.path.insert(0,'brain');sys.dont_write_bytecode=True
import packs
F=json.load(open('tools/packs_fixture.json'))
got=[[next((i for i in p['ids'] if i.startswith('PO-')),p['id']),p['st'],p['place'],p['addr'],p['shelf'],p['shop']] for p in packs.parse(F['mails'],F['now'])]
assert got==F['want'],got
assert packs.parse(F['mails'],F['now'])[0]['since']==1797854319000
import ask;assert any(t['name']=='get_packages' for t in ask.TOOLS)
print('packs ok')
PY
node tools/packs_tasks_test.js
