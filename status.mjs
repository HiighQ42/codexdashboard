const api='https://api.github.com/repos/HiighQ42/ChaoticFanGame';
const publisher=Number(document.querySelector('meta[name="status-publisher-id"]').content);
const phases={approval:'Wartet auf Freigabe',running:'Läuft',review:'Wartet auf Sichtprüfung',done:'Fertig',failed:'Fehlgeschlagen'};
const prefix='<!-- chaotic-runner-status:v1 -->\n```json\n';
const staleAfter=150;
let timer, clock, controller, records=new Map(), authenticated=false;
let fetchContext, refreshIssues;
const current=()=>Math.floor(Date.now()/1000);
const validTime=n=>Number.isSafeInteger(n)&&n>=1600000000&&n<=current()+60;

export function decode(comment,issue){
  if(!Number.isSafeInteger(publisher)||publisher<=0||comment.user?.id!==publisher||typeof comment.body!=='string'||comment.body.length>4096||
     !comment.body.startsWith(prefix)||!comment.body.endsWith('\n```'))return;
  try{
    const s=JSON.parse(comment.body.slice(prefix.length,-4));
    if(s.issue!==issue||!validTime(s.at)||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(s.run)||
       !Array.isArray(s.events)||!s.events.length||s.events.length>12)return;
    let last=0;
    for(const e of s.events){
      if(!Object.hasOwn(phases,e.phase)||!validTime(e.at)||e.at<last||e.at>s.at)return;
      last=e.at;
    }
    return {run:s.run,at:s.at,events:s.events.map(({phase,at})=>({phase,at}))};
  }catch{return;}
}
function phase(s){return s?.events.at(-1)?.phase;}
function live(s){return phase(s)==='running'&&current()-s.at<=staleAfter;}
export function label(n){
  const s=records.get(n);
  return !s||phase(s)==='running'&&!live(s)?'Keine aktuelle Meldung':phases[phase(s)];
}
function element(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
function format(at){return new Date(at*1000).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});}
export function paint(){
  if(!authenticated)return;
  const running=[...records].filter(([,s])=>live(s));
  document.querySelector('#now').textContent=running.length?running.map(([n])=>'#'+n).join(' · '):'Keine aktuelle Meldung';
  for(const badge of document.querySelectorAll('[data-issue-status]'))badge.textContent=label(+badge.dataset.issueStatus);
  const panel=document.querySelector('#timeline');
  if(!panel)return;
  const n=+panel.dataset.issue,s=records.get(n);
  const approval=document.querySelector('.device');
  if(approval)approval.hidden=['running','done','failed','review'].includes(phase(s));
  panel.replaceChildren(element('h3','Zeitleiste'),element('strong',label(n)));
  if(!s)return;
  panel.append(element('p','Lauf '+s.run+' · Letzte Meldung '+format(s.at)));
  const list=element('ol','');
  for(const e of [...s.events].reverse()){
    const row=element('li','');row.append(element('time',format(e.at)),element('span',phases[e.phase]));list.append(row);
  }
  panel.append(list);
}
export function attach(context,reload){fetchContext=context;refreshIssues=reload;}
export function loggedIn(){
  authenticated=true;document.querySelector('#live').hidden=false;
  clearInterval(clock);clock=setInterval(()=>{if(!document.hidden)paint();},5000);
  poll();
}
export function loggedOut(){
  authenticated=false;clearInterval(clock);clearTimeout(timer);controller?.abort();controller=null;
  records.clear();document.querySelector('#now').textContent='';document.querySelector('#live').hidden=true;
}
async function poll(){
  clearTimeout(timer);controller?.abort();
  if(!authenticated||document.hidden)return;
  const request=new AbortController();controller=request;
  const {token,issues}=fetchContext();
  try{
    const next=new Map();
    for(const n of publisher>0?issues:[]){
      for(let page=1;;page++){
        const r=await fetch(api+'/issues/'+n+'/comments?per_page=100&page='+page,{signal:request.signal,headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error'});
        if(!r.ok)throw Error('Statusabruf: HTTP '+r.status);
        const batch=await r.json();
        for(const c of batch){const s=decode(c,n);if(s&&(!next.has(n)||s.at>next.get(n).at))next.set(n,s);}
        if(batch.length<100)break;
      }
    }
    if(!request.signal.aborted){records=next;paint();}
  }catch(err){
    if(!request.signal.aborted)document.querySelector('#status').textContent='Status konnte nicht aktualisiert werden.';
  }finally{
    if(!request.signal.aborted&&authenticated&&!document.hidden)timer=setTimeout(refreshIssues,[...records.values()].some(live)?30000:120000);
  }
}
document.addEventListener('visibilitychange',()=>{
  clearTimeout(timer);
  if(document.hidden)controller?.abort();
  else if(authenticated)refreshIssues();
});
