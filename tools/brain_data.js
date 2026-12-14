// Pulls the day-plan building blocks out of the buddy (simulator/index.html) into brain/plan_data.json,
// so the server brain makes the same 30 built-in day plans as the simulator. Run by build.sh.
const fs=require('fs');const src=fs.readFileSync(process.argv[2],'utf8');
function grab(name){const i=src.indexOf('const '+name+'=');if(i<0)throw new Error('missing '+name);let j=src.indexOf('=',i)+1;
  const open=src[j],close={'[':']','{':'}'}[open];if(!close)throw new Error('bad '+name);let d=0,q=null;
  for(let k=j;k<src.length;k++){const c=src[k];if(q){if(c==='\\'){k++;continue}if(c===q)q=null;continue}
    if(c==="'"||c==='"'||c==='`'){q=c;continue}if(c===open)d++;else if(c===close){d--;if(!d)return Function('return '+src.slice(j,k+1))()}}
  throw new Error('unclosed '+name)}
const out={};for(const n of['DAYS','MOODS_D','MORNING','FBN','JN','THOUGHTS','HABN','NEWHAB'])out[n]=grab(n);
out.FB=Object.keys(out.FBN);out.HAB=Object.keys(out.HABN);
fs.writeFileSync(process.argv[3],JSON.stringify(out));console.log('plan data:',Object.entries(out).map(([k,v])=>k+'='+(Array.isArray(v)?v.length:Object.keys(v).length)).join(' '));
