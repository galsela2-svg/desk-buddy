/* packages <-> tasks (Gal 2026-12-22): two devices and one buddy screen share one fake Google Tasks list */
const F=require('./packs_fixture.json'),A=require('assert'),fs=require('fs');
const src=fs.readFileSync(__dirname+'/../pwa/packs.js','utf8'),wait=ms=>new Promise(r=>setTimeout(r,ms));
let G,n,mails,clock;const real=Date.now;Date.now=()=>clock+(real()-t00);const t00=real();
const remote=()=>G.filter(t=>!t.done);
async function dev(screen,mem={tasks:[]},store={}){
 const win={},ls={getItem:k=>k in store?store[k]:null,setItem(k,v){store[k]=String(v)}};if(screen)win.BuddyScreen={};
 const gcall=async(op,o={})=>{await wait(2);if(op==='mail')return{mail:mails};if(op==='tasks')return{tasks:remote().map(t=>({id:t.id,t:t.t}))};if(op==='addTask'){const t={id:'g'+(100+n++),t:o.title};G.push(t);return{id:t.id}}if(op==='doneTask'){G.find(t=>t.id===o.id).done=1;return{ok:1}}return{ok:1,min:0}};
 const syncTasks=async()=>{const j=await gcall('tasks'),ids=new Set(j.tasks.map(t=>t.id));for(const t of mem.tasks)if(t.gid&&!t.done&&!ids.has(t.gid))t.done=Date.now();for(const r of j.tasks)if(!mem.tasks.some(t=>t.gid===r.id))mem.tasks.push({id:r.id,gid:r.id,t:r.t,at:Date.now(),nextAsk:1,asks:0,done:0});return true};
 new Function('window','localStorage','setTimeout','setInterval','document','module',src)(win,ls,(f,ms)=>ms<1000&&setTimeout(f,ms),()=>{},{hidden:false,getElementById:()=>null},undefined);
 const P=win.BuddyPacks;P.init({gcall,sim(){},ok:()=>true,no:()=>'',mem:()=>mem,save(){},home:()=>'x',syncTasks});P.ready();
 return{P,mem,store,syncTasks,go:async()=>{await P.sync(0);await P.tasks();await wait(60);await P.tasks();await wait(60)}}}
const reset=()=>{G=[{id:'g1',t:'לקנות חלב'}];n=0;mails=F.mails;clock=F.now};
const waits=d=>d.P.now().filter(p=>p.st==='wait').length,T='לאסוף חבילה ממכולת הדוגמה, מספר ג 1234';
(async()=>{
 reset();let a=await dev();await a.go();await a.go();A.deepStrictEqual(remote().map(t=>t.t),['לקנות חלב',T]);
 A.strictEqual(a.mem.tasks.find(t=>t.t===T).asks,3);
 let b=await dev();await b.go();A.strictEqual(remote().length,2,'the second device adds nothing');A.strictEqual(b.mem.tasks.find(t=>t.t===T).asks,3,'no nagging on the second device');
 a.P.handle('אספתי את החבילות');await wait(150);A.deepStrictEqual(remote().map(t=>t.t),['לקנות חלב'],'collected closes the task');A.ok(a.mem.tasks.find(t=>t.t===T).done);
 await a.go();A.strictEqual(remote().length,1,'and it does not come back');
 await b.syncTasks();await b.P.tasks();await wait(100);A.strictEqual(waits(b),0,'task closed elsewhere takes the parcel away');A.strictEqual(remote().length,1);
 reset();a=await dev();await a.go();mails=F.mails.concat({from:'Israel Post',sub:'',txt:'לקוח יקר, תודה שאספת את המשלוח RS1111111111Y בדואר ישראל.',at:F.now+1000});clock+=5000;await a.go();A.deepStrictEqual(remote().map(t=>t.t),['לקנות חלב'],'thank-you mail closes the task');
 reset();a=await dev();b=await dev();await Promise.all([a.go(),b.go()]);await a.syncTasks();await a.go();await b.syncTasks();await b.go();await a.syncTasks();await a.go();
 A.strictEqual(remote().filter(t=>t.t===T).length,1,'two devices at once: one copy stays');A.strictEqual(waits(a)+waits(b),2,'and the parcel stays on both');
 const store={buddyMem1:JSON.stringify(a.mem)};const s=await dev(1,{tasks:[]},store);await s.go();const k=remote().length;s.P.handle('אספתי את החבילות');await wait(150);A.strictEqual(remote().length,k-1,'the button on a buddy screen closes it');
 reset();mails=mails.map(({txt,...m})=>({...m,snip:'x'}));a=await dev();await a.go();A.strictEqual(remote().length,1,'old bridge: no task without details');
 console.log('packs tasks ok');process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
