// يقارن اللاعبين المسجلين وعدد سباقات الأصدقاء بآخر فحص، ويكتب تعليقًا بالجديد فيصل إيميل لصاحب اللعبة
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const {GH_TOKEN,REPO,OWNER,SB,KEY,DRY}=process.env,TITLE='تنبيه اللاعبين الجدد';
// نفس فلتر الكلمات المسيئة الموجود في اللعبة
const src=readFileSync('index.html','utf8'),a=src.indexOf('const BADS=['),b=src.indexOf('function startWithName(');
if(a<0||b<a)throw new Error('name filter not found in index.html');
const bad=new Function(src.slice(a,b)+';return bad')();
const hash=n=>createHash('sha256').update(n).digest('hex').slice(0,10);
// الاسم يكتبه اللاعب: نبقي الحروف والأرقام والإيموجي فقط حتى لا يصير رابطًا أو إشارة لأحد
const clean=n=>{const t=String(n).replace(/[^\p{L}\p{M}\p{N}\p{Extended_Pictographic}\u200d\ufe0f ]/gu,' ').replace(/\s+/g,' ').trim().slice(0,16);return !t||bad(n)||bad(t)?'لاعب':t};
async function players(){const all=[];for(let i=0;;i+=1000){const r=await fetch(`${SB}/rest/v1/scores?select=name,level&order=name&limit=1000&offset=${i}`,{headers:{apikey:KEY},signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error('players '+r.status);const d=await r.json();all.push(...d);if(d.length<1000)return all}}
async function gh(m,p,body){const r=await fetch(`https://api.github.com/repos/${REPO}${p}`,{method:m,headers:{authorization:'Bearer '+GH_TOKEN,accept:'application/vnd.github+json'},body:body&&JSON.stringify(body)});if(!r.ok)throw new Error(`${m} ${p} ${r.status}`);return r.json()}
// عدد السباقات (بدون أسماء). يرجع null إذا ما انضاف جدولها في Supabase أو تعذر الاتصال، فما يتعطل تنبيه اللاعبين
async function races(){try{const r=await fetch(`${SB}/rest/v1/rpc/race_stats`,{method:'POST',headers:{apikey:KEY,'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(20000)});if(!r.ok){console.log('races',r.status);return null}const d=await r.json();return Number.isInteger(d.total)?d:null}catch(e){console.log('races',e.message);return null}}
// رقم آخر بلاغ فقط (بدون أسماء، لأن هذه الصفحة عامة)
async function reports(){try{const r=await fetch(`${SB}/rest/v1/rpc/report_last`,{method:'POST',headers:{apikey:KEY,'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(20000)});if(!r.ok){console.log('reports',r.status);return null}const d=await r.json();return Number.isInteger(d)?d:null}catch(e){console.log('reports',e.message);return null}}
const rp=await reports(),list=await players(),keys=list.map(p=>hash(p.name)),rc=await races();
const page=(n,q)=>`العدد: ${list.length}\n\n@${OWNER} بيوصلك إيميل هنا لما يسجل لاعب جديد أو يتسابق أصدقاء مع بعض في ثعلوب ظفار. لا تقفل هذه الصفحة ولا تعدلها.\n\n<!-- seen:${keys.join(',')} -->\n<!-- races:${n} -->\n<!-- reports:${q} -->`;
const issue=DRY?{number:0,body:DRY}:(await gh('GET','/issues?state=open&per_page=100')).find(i=>i.title===TITLE&&i.user.login==='github-actions[bot]');
if(!issue){await gh('POST','/issues',{title:TITLE,body:page(rc?rc.total:0,rp||0)});console.log('created')}
else{
  const was=(issue.body||'').replace(/\r/g,''),seen=/<!-- seen:([0-9a-f,]*) -->/.exec(was),old=new Set(seen?seen[1].split(','):keys),fresh=list.filter(p=>!old.has(hash(p.name)));
  const rw=+(/<!-- races:(\d+) -->/.exec(was)||[0,0])[1],pw=+(/<!-- reports:(\d+) -->/.exec(was)||[0,0])[1],newR=rp===null?0:Math.max(0,rp-pw),more=rc?Math.max(0,rc.total-rw):0,msg=[];
  console.log('total',list.length,'new',fresh.length,'races',rc?rc.total:'-','new',more);
  if(fresh.length){
    const rows=fresh.slice(0,30).map(p=>`${clean(p.name)} (المرحلة ${p.level|0})`),rest=fresh.length-rows.length;
    msg.push(fresh.length===1?`🦊 لاعب جديد: ${rows[0]}. المجموع الآن ${list.length} لاعب.`:`🦊 لاعبين جدد: ${fresh.length}. المجموع الآن ${list.length} لاعب.\n\n${rows.map(r=>'- '+r).join('\n')}${rest>0?`\n- و${rest} غيرهم`:''}`)}
  if(more)msg.push(`🏁 ${more===1?`أصدقاء تسابقوا مع بعض أونلاين في المرحلة ${rc.lvl|0}`:`سباقات أونلاين جديدة بين الأصدقاء: ${more}، وآخرها في المرحلة ${rc.lvl|0}`}. مجموع السباقات: ${rc.total}.`);
  if(newR)msg.push(`🚩 وصل ${newR===1?'بلاغ جديد':'بلاغات جديدة: '+newR} على لاعب في السباق العشوائي. اسأل كلود: «وريني البلاغات».`);
  if(DRY)console.log(msg.join('\n\n'));
  else{if(msg.length)await gh('POST',`/issues/${issue.number}/comments`,{body:`@${OWNER} `+msg.join('\n\n')});
    const body=page(rc?rc.total:rw,rp===null?pw:rp);if(body!==was)await gh('PATCH',`/issues/${issue.number}`,{body})}}
