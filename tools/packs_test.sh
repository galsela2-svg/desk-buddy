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
/* the whole path with a fake bridge: a new one (gives txt) and an old one (does not) */
(async()=>{for(const old of[0,1]){let calls=0;const mem={},sent=[];
 P.init({ok:()=>true,no:()=>'',mem:()=>mem,save(){},sim:(k,o)=>sent.push(o.list),gcall:async(op,o)=>{calls++;if(!old)return{mail:F.mails};
  const m=F.mails.filter(m=>o.full||(m.from==='Israel Post'&&m.txt.includes(o.q.match(/"([^"]+)"/)[1])));return{mail:m.map(({txt,...r})=>({...r,snip:'x'}))}}});
 const D=Date.now;Date.now=()=>F.now+old*7e6;const r=await P.handle('איפה החבילה שלי?').p;console.log(old?'old bridge:':'new bridge:',r);
 A.ok(r.includes(old?'מחכה לך לאיסוף':'מחכה לך במכולת הדוגמה, הדקל 5 חיפה. המספר שלה: ג 1234'));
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
