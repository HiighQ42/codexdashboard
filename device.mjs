const api='https://api.github.com/repos/HiighQ42/ChaoticFanGame';
const algorithm={name:'ECDSA',namedCurve:'P-256'};
const signing={name:'ECDSA',hash:'SHA-256'};
const enc=new TextEncoder();
const receipts=new Set();
let session=0, busy=false;
export function forgetApprovals(){session++; receipts.clear();}
function node(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
function b64(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes)));}
async function hash(data){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',data))].map(x=>x.toString(16).padStart(2,'0')).join('');}
function database(){
  return new Promise((ok,no)=>{
    const req=indexedDB.open('chaotic-device-v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('device');
    req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error);
  });
}
async function device(create=false){
  const db=await database();
  try{
    const candidate=create?await crypto.subtle.generateKey(algorithm,false,['sign','verify']):null;
    return await new Promise((ok,no)=>{
      const tx=db.transaction('device',create?'readwrite':'readonly'),store=tx.objectStore('device');
      const read=store.get('key');let result;
      read.onsuccess=()=>{result=read.result;if(!result&&candidate){result=candidate;store.add(result,'key');}};
      tx.oncomplete=()=>ok(result);tx.onabort=()=>no(tx.error);
    });
  }finally{db.close();}
}
export function controls(issue,token){
  const panel=node('section','');panel.className='device';
  const info=node('details',''),summary=node('summary','Gerät koppeln');
  const help=node('p','Einmalig im VPS-Terminal das Kopplungsskript starten und diesen öffentlichen Schlüssel einfügen. Der private Geräteschlüssel bleibt im Browser.');
  const show=node('button','Öffentlichen Geräteschlüssel anzeigen');
  show.onclick=async()=>{
    try{
      const k=await device(true),raw=await crypto.subtle.exportKey('spki',k.publicKey);
      const field=node('textarea','');field.readOnly=true;field.value=b64(raw);field.setAttribute('aria-label','Öffentlicher Geräteschlüssel');field.onclick=()=>field.select();
      info.append(node('p','Fingerabdruck: '+(await hash(raw)).slice(0,16)),field);show.hidden=true;
    }catch{show.textContent='Gerätespeicher nicht verfügbar. Bitte im normalen Browser öffnen.';}
  };
  info.append(summary,help,show);
  const grant=node('button','Diese Fassung freigeben');grant.className='action';
  const feedback=node('p','');feedback.setAttribute('role','status');
  const task=JSON.stringify([issue.title,issue.body??'']),key=issue.number+'\n'+task;
  if(receipts.has(key)){grant.disabled=true;feedback.textContent='Signierte Freigabe gesendet – wartet auf VPS.';}
  grant.onclick=async()=>{
    if(busy)return;busy=true;grant.disabled=true;
    const generation=session;
    try{
      const k=await device();if(!k){info.open=true;throw Error('Bitte dieses Gerät zuerst einmalig koppeln.');}
      const opts={cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+token}};
      const identity=await fetch('https://api.github.com/user',opts);
      if(!identity.ok||(await identity.json()).id!==240722056)throw Error('Für die Freigabe den persönlichen GitHub-Token von HiighQ42 verwenden.');
      const r=await fetch(api+'/issues/'+issue.number,opts);
      if(!r.ok)throw Error('Die aktuelle Fassung konnte nicht geprüft werden.');
      const fresh=await r.json();
      if(fresh.state!=='open'||fresh.pull_request||fresh.number!==issue.number||JSON.stringify([fresh.title,fresh.body??''])!==task)
        throw Error('Auftrag geändert oder geschlossen. Bitte neu laden und erneut prüfen.');
      const msg='chaotic-device-approval:v1\nHiighQ42/ChaoticFanGame\n'+issue.number+'\n'+await hash(enc.encode(task));
      const signature=b64(await crypto.subtle.sign(signing,k.privateKey,enc.encode(msg)));
      if(generation!==session||!panel.isConnected)return;
      const posted=await fetch(api+'/issues/'+issue.number+'/comments',{...opts,method:'POST',headers:{...opts.headers,'Content-Type':'application/json'},body:JSON.stringify({body:'<!-- chaotic-device-approval:v1 -->\n'+signature})});
      if(!posted.ok)throw Error('Freigabe nicht gesendet (HTTP '+posted.status+'). Ein persönlicher Token mit Issues-Schreibrecht wird benötigt.');
      if(generation===session){receipts.add(key);feedback.textContent='Signierte Freigabe gesendet – wartet auf VPS.';}
    }catch(e){feedback.textContent=e.message;}finally{busy=false;grant.disabled=receipts.has(key);}
  };
  panel.append(info,grant,feedback);return panel;
}
