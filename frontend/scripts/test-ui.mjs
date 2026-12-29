/* DOM-level integration against the local FastAPI demo server. */
import { JSDOM } from 'jsdom';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const api = process.env.TEST_API || 'http://127.0.0.1:8000';
const file=(await readdir('dist/assets')).find(n=>n.endsWith('.js'));
const code=await readFile('dist/assets/'+file,'utf8');
function setup(hash='', stored=null) {
  const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost:5173/'+hash,runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window;
  w.fetch=(url,options)=>fetch(api+url,options);
  w.AbortSignal=AbortSignal;
  Object.defineProperty(w.crypto,'randomUUID',{value:randomUUID});
  if(stored!==null) w.localStorage.setItem('rescue360.demo.records.v1',stored);
  w.eval(code);
  return dom;
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label) {
  for(let i=0;i<100;i++){if(fn())return;await wait(100);}
  throw new Error('Timed out: '+label);
}
function click(w, text){
  const button=[...w.document.querySelectorAll('button')].find(x=>x.textContent.trim().includes(text));
  assert.ok(button,text); button.click();
}
function select(w,id,value){
  const input=w.document.querySelector('#'+id);input.value=value;
  input.dispatchEvent(new w.Event('change',{bubbles:true}));
}
let rider=setup();
let w=rider.window;
const text=()=>w.document.body.textContent;
const status=()=>w.document.querySelector('.record-top .status')?.textContent;
let responder;
try{
  await until(()=>text().includes('Demo server connected'),'server health');
  select(w,'scenario','normal');click(w,'Run scenario');
  await until(()=>text().includes('No suspected impact detected'),'normal movement');
  select(w,'scenario','impact');click(w,'Run scenario');
  await until(()=>text().includes('Suspected impact detected'),'impact detected');
  click(w,'Cancel alert');
  await until(()=>text().includes('False alarm cancelled'),'cancel');
  select(w,'quality','missing');
  w.document.querySelector('input[type=checkbox]').click();
  await until(()=>text().includes('Offline simulation'),'offline');
  click(w,'Send demo SOS');
  await until(()=>status()==='Pending','pending offline alert');
  assert.ok(text().includes('Coordinates unavailable'));
  const local=JSON.parse(w.localStorage.getItem('rescue360.demo.records.v1'))[0];
  const pre=await (await fetch(api+'/api/incidents')).json();
  assert.ok(!pre.some(r=>r.id===local.id));
  const stored=w.localStorage.getItem('rescue360.demo.records.v1');
  rider.window.close();
  rider=setup('',stored);
  w=rider.window;
  await until(()=>status()==='Sent','retry after reload');
  const list=await (await fetch(api+'/api/incidents')).json();
  assert.equal(list.filter(r=>r.id===local.id).length,1);
  responder=setup('#responder');
  const rw=responder.window;
  await until(()=>rw.document.querySelector('.record-top .status')?.textContent==='Sent','responder sent');
  click(rw,'Confirm receipt');
  await until(()=>status()==='Received','receipt reflected');
  click(rw,'Acknowledge demo alert');
  await until(()=>status()==='Acknowledged','acknowledgment reflected');
  console.log('UI integration passed: normal, impact cancellation, offline queue, persisted queue reload, retry same ID, receipt and acknowledgement');
} finally {rider.window.close();responder?.window.close();}
