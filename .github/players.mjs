// يقارن اللاعبين المسجلين بآخر فحص، ويكتب تعليقًا فيه اسم كل لاعب جديد فيصل إيميل لصاحب اللعبة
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
const list=await players(),keys=list.map(p=>hash(p.name));
const body=`العدد: ${list.length}\n\n@${OWNER} بيوصلك إيميل هنا لما يسجل لاعب جديد في ثعلوب ظفار. لا تقفل هذه الصفحة ولا تعدلها.\n\n<!-- seen:${keys.join(',')} -->`;
const issue=DRY?{number:0,body:DRY}:(await gh('GET','/issues?state=open&per_page=100')).find(i=>i.title===TITLE&&i.user.login==='github-actions[bot]');
if(!issue){await gh('POST','/issues',{title:TITLE,body});console.log('created')}
else{
  const seen=/<!-- seen:([0-9a-f,]*) -->/.exec(issue.body||''),old=new Set(seen?seen[1].split(','):keys),fresh=list.filter(p=>!old.has(hash(p.name)));
  console.log('total',list.length,'new',fresh.length);
  if(fresh.length){
    const rows=fresh.slice(0,30).map(p=>`${clean(p.name)} (المرحلة ${p.level|0})`),more=fresh.length-rows.length;
    const text=fresh.length===1?`@${OWNER} 🦊 لاعب جديد: ${rows[0]}. المجموع الآن ${list.length} لاعب.`:`@${OWNER} 🦊 لاعبين جدد: ${fresh.length}. المجموع الآن ${list.length} لاعب.\n\n${rows.map(r=>'- '+r).join('\n')}${more>0?`\n- و${more} غيرهم`:''}`;
    if(DRY)console.log(text);else await gh('POST',`/issues/${issue.number}/comments`,{body:text})}
  if(!DRY&&(fresh.length||!seen||old.size!==keys.length))await gh('PATCH',`/issues/${issue.number}`,{body})}
