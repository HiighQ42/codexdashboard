import {controls,forgetApprovals} from './device.mjs';
import * as statusView from './status.mjs';
import {marked} from 'marked';
import DOMPurify from 'dompurify';
const $=id=>document.getElementById(id);
let token='',rows=[],selected=0,generation=0;
function node(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
function render(){
  const q=$('search').value.toLowerCase(),visible=rows.filter(i=>(i.number+' '+i.title).toLowerCase().includes(q));
  const active=visible.find(i=>i.number===selected)||visible[0];
  const list=$('list'),detail=$('detail');list.replaceChildren();detail.replaceChildren();
  if(!active){statusView.paint();list.append(node('p',q?'Kein Treffer.':'Keine offenen Aufträge.'));return;}
  for(const i of visible){const b=node('button','');b.className='card';b.setAttribute('aria-current',i===active);const badge=node('span',statusView.label(i.number));badge.dataset.issueStatus=i.number;b.append(node('small','#'+i.number+' · Issue offen'),badge,node('strong',i.title.slice('[VPS-Auftrag]'.length).trim()),node('span',(i.body||'').replace(/\s+/g,' ').slice(0,115)));b.onclick=()=>{selected=i.number;document.body.classList.add('opened');render();$('heading').focus();};list.append(b);}
  const back=node('button','Zur Liste');back.className='back';back.onclick=()=>{document.body.classList.remove('opened');$('list').querySelector('[aria-current=true]').focus();};
  const h=node('h2',active.title.slice('[VPS-Auftrag]'.length).trim());h.id='heading';h.tabIndex=-1;
  const md=node('div','');md.innerHTML=DOMPurify.sanitize(marked.parse(active.body||'Keine Beschreibung.'),{ALLOWED_TAGS:['p','ul','ol','li','pre','code','strong','em','blockquote','h1','h2','h3','h4','br','hr','table','tr','th','td','thead','tbody'],ALLOWED_ATTR:[]});
  const src=node('details','');src.append(node('summary','Originaltext ansehen'),node('pre',active.title+'\n\n'+(active.body||'')));
  const timeline=node('section','');timeline.id='timeline';timeline.dataset.issue=active.number;
  detail.append(back,node('small','#'+active.number+' / Issue'),h,timeline,md,src,controls(active,token));statusView.paint();
}
async function load(){
  if(document.hidden)return;const id=++generation;const all=[];$('status').textContent='Aufträge werden geladen …';
  try{for(let page=1;;page++){if(id!==generation||document.hidden)return;const res=await fetch('https://api.github.com/repos/HiighQ42/ChaoticFanGame/issues?state=open&per_page=100&page='+page,{headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error'});if(id!==generation)return;if(!res.ok){if(res.status===401||res.status===403)reset();throw Error('GitHub meldet HTTP '+res.status+'. Bitte prüfe Repo-Zugriff und Issues-Leserecht.');}const batch=await res.json();all.push(...batch.filter(i=>!i.pull_request&&i.number!==6&&i.title.startsWith('[VPS-Auftrag]')));if(batch.length<100)break;}
  if(id!==generation)return;rows=all;$('key').value='';$('gate').hidden=true;$('desk').hidden=false;$('exit').hidden=false;$('status').textContent='';render();statusView.loggedIn();}
  catch(err){if(id===generation){if($('desk').hidden)reset();else statusView.loggedIn();$('status').textContent=err.message;}}
}
function reset(clear=true){forgetApprovals();statusView.loggedOut();generation++;token='';rows=[];selected=0;$('search').value='';$('key').value='';$('list').replaceChildren();$('detail').replaceChildren();$('desk').hidden=true;$('exit').hidden=true;$('gate').hidden=false;document.body.classList.remove('opened');if(clear)$('status').textContent='';}
$('login').onsubmit=e=>{e.preventDefault();const value=$('key').value.trim();if(!value.startsWith('github_pat_')){$('status').textContent='Bitte einen Fine-grained Token verwenden.';return;}token=value;load();};
$('search').oninput=render;$('refresh').onclick=load;$('exit').onclick=()=>reset();window.addEventListener('pagehide',()=>reset());

statusView.attach(()=>({token,issues:rows.map(i=>i.number)}),load);
