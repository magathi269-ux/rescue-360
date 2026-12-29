import React, {useState, useRef, useEffect, useCallback} from 'react';
import {createRoot} from 'react-dom/client';
import {STATES, CONTACTS, SCENARIOS, detectImpact, incidentPayload, mergeRecord, payloadOf} from './core';
import './styles.css';

const STORE = 'rescue360.demo.records.v1';
const API = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '') + '/api';
const STATUS_INFO = ['Stored on device', 'Server accepted', 'Recipient confirmed', 'Recipient responded'];
const dateLabel = value => value ? new Date(value).toLocaleString(undefined, {
  month:'short', day:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit'
}) : 'Unavailable';
const shortId = id => id ? id.slice(0,8).toUpperCase() : '—';

async function request(path, options = {}) {
  const res = await fetch(API + path, {signal: AbortSignal.timeout(6000), ...options,
    headers: {'Content-Type':'application/json', ...options.headers}});
  if (!res.ok) throw new Error('Request failed (' + res.status + ')');
  return res.json();
}
function readLocal() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE) || '[]');
    return Array.isArray(stored) ? stored.filter(r => r.id && STATES.includes(r.status) && Array.isArray(r.events)) : [];
  } catch { return []; }
}
function Icon({name}) {
  const shapes = {
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
    activity: <path d="M2 12h4l3-7 4 14 3-7h6"/>,
    pin: <><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    users: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/></>,
    arrow: <path d="M5 12h14m-6-6 6 6-6 6"/>,
    check: <path d="m5 12 5 5L19 7"/>,
    wifi: <><path d="M3 8a14 14 0 0 1 18 0M6 12a9 9 0 0 1 12 0m-9 4a4 4 0 0 1 6 0"/><circle cx="12" cy="20" r=".7"/></>,
    alert: <><path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v4m0 3h.01"/></>,
    phone: <><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/></>,
    inbox: <><path d="M4 4h16l2 12v4H2v-4L4 4Z"/><path d="M2 16h6l2 2h4l2-2h6"/></>,
    refresh: <><path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/></>,
  };
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none">{shapes[name]}</svg>;
}
function Status({status}) {return <span className={'status '+status.toLowerCase()}><span className="dot"/>{status}</span>;}
function Journey({record}) {
  const stage = record ? STATES.indexOf(record.status) : -1;
  return <div className="journey">{STATES.map((state,i) => <div key={state} className={'journey-step '+(i===stage?'current':i<stage?'done':'')}>
    <div className="step-dot">{i<stage?<Icon name="check"/>:i+1}</div>
    <div><b>{state}</b><small>{STATUS_INFO[i]}</small></div>
  </div>)}</div>;
}
function Details({record}) {
  const l=record.location;
  return <dl className="details">
    <div><dt>Incident ID</dt><dd title={record.id}>{shortId(record.id)}</dd></div>
    <div><dt>Reported</dt><dd>{dateLabel(record.created_at)}</dd></div>
    <div><dt>Source</dt><dd>{record.source === 'sensor' ? 'Simulated impact' : 'Manual SOS'}</dd></div>
    <div><dt>Mock recipient</dt><dd>{CONTACTS[record.recipient]}</dd></div>
    <div className="wide"><dt>Location <span className={'quality '+l.quality}>{l.quality}</span></dt>
      <dd>{l.latitude == null ? 'Coordinates unavailable' : l.latitude.toFixed(5) + ', ' + l.longitude.toFixed(5) + ' (fictional)'}</dd>
      <small>{l.updated_at ? 'Last fix: '+dateLabel(l.updated_at)+' • ±'+l.accuracy_m+' m (simulated)' : 'No location fix was recorded.'}</small>
      {l.quality==='stale' && <small className="warning">Last known position may be outdated.</small>}
      {l.landmark && <small>Landmark: {l.landmark}</small>}
    </div>
  </dl>;
}
function RecordView({record, children}) {
  return <><div className="record-top"><div><div className="eyebrow">Incident {shortId(record.id)}</div><h2>{record.source==='sensor'?'Suspected impact':'Manual SOS'}</h2></div><Status status={record.status}/></div>
    <Journey record={record}/><Details record={record}/>{children}
    <h3 className="events-title">Activity log</h3><ol className="events">{record.events.slice().reverse().map((event,i)=>
      <li key={event.status+event.at+i}><span className="event-dot"/><div><b>{event.detail}</b><small>{dateLabel(event.at)}</small></div><span className="event-state">{event.status}</span></li>
    )}</ol>
    <p className="note">Receipt or acknowledgement is not confirmation that emergency help is on the way.</p>
  </>;
}
function Header({view, change}) {
  return <header className="topbar"><div className="brand"><div className="brandmark"><Icon name="shield"/></div><div><strong>RESCUE<span>360</span></strong><small>Road safety alert coordination</small></div></div>
    <nav className="tabs" aria-label="View"><button className={view==='rider'?'selected':''} onClick={()=>change('rider')}><Icon name="phone"/> Road user</button><button className={view==='responder'?'selected':''} onClick={()=>change('responder')}><Icon name="inbox"/> Responder</button></nav>
    <span className="demo-tag"><span className="dot"/> Simulation</span></header>;
}
function Rider() {
  const [records,setRecords]=useState(readLocal);
  const recordsRef=useRef(records);
  const [selected,setSelected]=useState(records[0]?.id || null);
  const [recipient,setRecipient]=useState('family-demo');
  const [quality,setQuality]=useState('fresh');
  const [landmark,setLandmark]=useState('Demo highway milestone');
  const [scenario,setScenario]=useState('impact');
  const [trace,setTrace]=useState(null);
  const [message,setMessage]=useState('Ready for a simulated test.');
  const [countdown,setCountdown]=useState(null);
  const crashRef=useRef(null);
  const [offline,setOffline]=useState(false);
  const [browserOnline,setBrowserOnline]=useState(navigator.onLine);
  const [apiOnline,setApiOnline]=useState(false);
  const [storageError,setStorageError]=useState(false);
  const busy=useRef(false);
  const connected=!offline && browserOnline;
  const selectedRecord=records.find(r=>r.id===selected) || records[0];
  const save=useCallback((next)=>{
    try { localStorage.setItem(STORE, JSON.stringify(next)); setStorageError(false); }
    catch { setStorageError(true); }
    recordsRef.current=next;
    setRecords(next);
  },[]);
  const sync=useCallback(async()=>{
    if (!connected || busy.current) return;
    busy.current=true;
    try {
      await request('/health');
      setApiOnline(true);
      for (const local of [...recordsRef.current]) {
        try {
          const remote=local.status==='Pending' ? await request('/incidents',{method:'POST',body:JSON.stringify(payloadOf(local))})
             : await request('/incidents/'+local.id);
          save(recordsRef.current.map(r=>r.id===local.id ? mergeRecord(r,remote):r));
        } catch(error) {
          if(local.status==='Pending') setMessage('Alert remains pending: '+error.message+'. Retrying when available.');
        }
      }
    } catch {setApiOnline(false);}
    finally {busy.current=false;}
  },[connected,save]);
  useEffect(()=>{
    function online(){setBrowserOnline(navigator.onLine);}
    window.addEventListener('online',online);window.addEventListener('offline',online);
    return ()=>{window.removeEventListener('online',online);window.removeEventListener('offline',online);};
  },[]);
  useEffect(()=>{
    sync();
    const id=setInterval(sync,2500);
    return ()=>clearInterval(id);
  },[sync]);
  const create=useCallback((source, peak=null)=>{
    const id=crypto.randomUUID();
    const payload=incidentPayload({id,source,recipient,quality,landmark:landmark.trim(),peak});
    const record={...payload,status:'Pending',events:[{status:'Pending',at:payload.created_at,detail:'Incident saved on this device'}]};
    save([record,...recordsRef.current]);setSelected(id);
    setMessage('Demo incident '+shortId(id)+' created. '+(connected?'Attempting delivery.':'Stored for retry when connected.'));
    sync();
  },[recipient,quality,landmark,save,connected,sync]);
  function clearCrash() {crashRef.current=null;setCountdown(null);}
  function submitCrash(){
    if(!crashRef.current)return;
    const peak=crashRef.current.peak;
    clearCrash();create('sensor',peak);
  }
  useEffect(()=>{
    if(countdown===null)return;
    if(countdown===0){submitCrash();return;}
    const timer=setTimeout(()=>setCountdown(v=>v===null?null:Math.max(0,v-1)),1000);
    return ()=>clearTimeout(timer);
  },[countdown,create]);
  function runMotion(){
    const sample=SCENARIOS[scenario];setTrace(sample.samples);
    if(detectImpact(sample.samples)){
      crashRef.current={peak:Math.max(...sample.samples)};setCountdown(10);
      setMessage('Suspected impact detected in a fictional sensor trace.');
    } else setMessage('No suspected impact detected in this simulated trace.');
  }
  function cancel(){clearCrash();setMessage('False alarm cancelled. No incident was created.');}
  const pending=records.filter(r=>r.status==='Pending').length;
  return <>
    <div className="page-heading"><div><div className="eyebrow">Road user workspace</div><h1>Every alert has a journey.</h1><p>Create a fictional incident, test delivery, and follow the response.</p></div>
      <div className={'connection '+(connected&&apiOnline?'available':'unavailable')}><Icon name="wifi"/><div><strong>{!connected?'Offline simulation':apiOnline?'Demo server connected':'Server unavailable'}</strong><small>{pending} alert{pending===1?'':'s'} pending</small></div></div></div>
    <div className="demo-banner"><Icon name="alert"/><span><b>Test mode only.</b> No real emergency messages, calls, or dispatch. Do not test while driving.</span></div>
    {storageError&&<div className="demo-banner"><Icon name="alert"/> Local device storage is unavailable. Pending records may be lost after closing the app.</div>}
    <div className="workspace">
      <aside className="left-col">
        <section className="card sos-card">
          <div className="card-header"><Icon name="shield"/><h2>Create a demo alert</h2></div>
          <p>Manual SOS creates one incident immediately using the test settings below.</p>
          <button className="sos-button" onClick={()=>{clearCrash();create('manual');}}><span className="sos-symbol">SOS</span><span>Send demo SOS</span><Icon name="arrow"/></button>
          <div className="field"><label htmlFor="recipient">Mock recipient</label><select id="recipient" value={recipient} disabled={countdown!==null} onChange={e=>setRecipient(e.target.value)}>{Object.entries(CONTACTS).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></div>
          <div className="field"><label htmlFor="quality">GPS simulation</label><select id="quality" value={quality} disabled={countdown!==null} onChange={e=>setQuality(e.target.value)}><option value="fresh">Fresh location fix</option><option value="stale">Stale / uncertain fix</option><option value="missing">Location unavailable</option></select></div>
          <div className="field"><label htmlFor="landmark">Fictional landmark (optional)</label><input id="landmark" maxLength="100" value={landmark} disabled={countdown!==null} onChange={e=>setLandmark(e.target.value)} placeholder="Example road marker"/></div>
        </section>
        <section className="card"><div className="card-header"><Icon name="activity"/><h2>Motion simulator</h2></div><p>Use prerecorded fictional readings to test the cancellation window.</p>
          <div className="field"><label htmlFor="scenario">Sensor scenario</label><select id="scenario" disabled={countdown!==null} value={scenario} onChange={e=>setScenario(e.target.value)}>{Object.entries(SCENARIOS).map(([key,s])=><option key={key} value={key}>{s.label}</option>)}</select></div>
          {trace&&<div className="trace" aria-label={'Simulated acceleration: '+trace.join(', ')+' g'}>{trace.map((v,i)=><div key={i}><span style={{height:(v/5*76)+'px'}} className={v>=3?'impact-bar':''}/><small>{v}g</small></div>)}</div>}
          <button className="secondary full" disabled={countdown!==null} onClick={runMotion}>Run scenario <Icon name="arrow"/></button>
          {countdown!==null&&<div className="countdown" role="alert"><strong>{countdown}s • Suspected impact</strong><p>Cancel a false alarm or create the demo incident now.</p><div className="button-row"><button className="secondary" onClick={cancel}>Cancel alert</button><button className="primary" onClick={submitCrash}>Send now</button></div></div>}
        </section>
        <section className="card compact"><div className="card-header"><Icon name="wifi"/><h2>Connection test</h2></div><label className="switch-row"><span><b>Simulate offline</b><small>Queue alerts without attempting delivery</small></span><input type="checkbox" checked={offline} onChange={e=>setOffline(e.target.checked)}/></label><button className="secondary full" disabled={!connected} onClick={sync}><Icon name="refresh"/> Retry / refresh</button></section>
      </aside>
      <main className="right-col">
        <section className="card tracking-card"><div className="tracking-header"><h2>Alert tracking</h2><span className="counter">{records.length} incident{records.length===1?'':'s'}</span></div>
          <div className="message" role="status"><Icon name="activity"/>{message}</div>
          {selectedRecord?<RecordView record={selectedRecord}/>:<><Journey/><div className="empty"><div className="empty-icon"><Icon name="inbox"/></div><h2>No incidents yet</h2><p>Run a motion scenario or send a demo SOS. The alert and its four delivery states will appear here.</p></div></>}
        </section>
        <section className="card"><div className="card-header"><Icon name="clock"/><h2>Incident history</h2></div>
          {records.length ? <div className="history">{records.map(r=><button key={r.id} className={'history-item '+(selectedRecord?.id===r.id?'active':'')} onClick={()=>setSelected(r.id)}><div><b>{shortId(r.id)} · {r.source==='sensor'?'Impact':'SOS'}</b><small>{dateLabel(r.created_at)}</small></div><Status status={r.status}/></button>)}</div>
            :<p className="muted">No local records.</p>}</section>
      </main>
    </div>
  </>;
}
function Responder(){
  const [list,setList]=useState([]);
  const [selected,setSelected]=useState(null);
  const [online,setOnline]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [filter,setFilter]=useState('All');
  const refresh=useCallback(async()=>{
    try{const next=await request('/incidents');setList(next);setOnline(true);}
    catch{setOnline(false);}
  },[]);
  useEffect(()=>{refresh();const id=setInterval(refresh,2500);return()=>clearInterval(id);},[refresh]);
  const filtered=list.filter(r=>filter==='All'||r.status===filter);
  const record=filtered.find(r=>r.id===selected)||filtered[0];
  async function transition(status){
    if(!record||busy)return;
    setBusy(true);setError('');
    try{const next=await request('/incidents/'+record.id+'/status',{method:'PATCH',body:JSON.stringify({status})});
      setList(previous=>previous.map(r=>r.id===next.id?next:r));setSelected(next.id);setFilter('All');}
    catch(e){setError(e.message+' — try refreshing.');}
    finally{setBusy(false);}
  }
  return <>
    <div className="page-heading"><div><div className="eyebrow">Mock responder workspace</div><h1>Incident inbox</h1><p>Review fictional incidents and explicitly confirm receipt and response.</p></div><div className={'connection '+(online?'available':'unavailable')}><Icon name="wifi"/><div><strong>{online?'Demo server connected':'Server unavailable'}</strong><small>{list.length} server records</small></div></div></div>
    <div className="demo-banner"><Icon name="alert"/> Mock recipient dashboard. Nothing here contacts emergency services or dispatches help.</div>
    <div className="metrics">{['Sent','Received','Acknowledged'].map(s=><div className="card metric" key={s}><Status status={s}/><strong>{list.filter(r=>r.status===s).length}</strong><small>{s==='Sent'?'Awaiting receipt':s==='Received'?'Awaiting acknowledgement':'Confirmed in demo'}</small></div>)}</div>
    <div className="workspace responder-layout"><aside className="card inbox"><div className="tracking-header"><h2>All incidents</h2><button className="icon-button" aria-label="Refresh inbox" onClick={refresh}><Icon name="refresh"/></button></div><label className="field"><span>Filter by status</span><select value={filter} onChange={e=>setFilter(e.target.value)}>{['All','Sent','Received','Acknowledged'].map(s=><option key={s}>{s}</option>)}</select></label>
      <div className="history">{filtered.length?filtered.map(r=><button key={r.id} className={'history-item '+(record?.id===r.id?'active':'')} onClick={()=>setSelected(r.id)}><div><b>{shortId(r.id)}</b><small>{r.source==='sensor'?'Suspected impact':'Manual SOS'}</small><small>{dateLabel(r.created_at)}</small></div><Status status={r.status}/></button>):<p className="muted">No incidents match this view.</p>}</div></aside>
      <section className="card tracking-card">{record?<RecordView record={record}>
        <div className="responder-actions"><h3>Recipient action</h3>{record.status==='Sent'?<button className="primary" disabled={!online||busy} onClick={()=>transition('Received')}><Icon name="check"/> Confirm receipt</button>:record.status==='Received'?<button className="primary" disabled={!online||busy} onClick={()=>transition('Acknowledged')}><Icon name="check"/> Acknowledge demo alert</button>:<div className="completed"><Icon name="check"/> Demo acknowledgement recorded.</div>}{error&&<p role="alert" className="warning">{error}</p>}</div>
      </RecordView>:<div className="empty"><div className="empty-icon"><Icon name="inbox"/></div><h2>No incident selected</h2><p>Send an alert in the Road user view. It will appear here after the server accepts it.</p></div>}</section></div>
  </>;
}
function App(){
  const [view,setView]=useState(location.hash==='#responder'?'responder':'rider');
  const [hasRider,setHasRider]=useState(location.hash!=='#responder');
  useEffect(()=>{if(view==='rider')setHasRider(true);},[view]);
  useEffect(()=>{const listener=()=>setView(location.hash==='#responder'?'responder':'rider');window.addEventListener('hashchange',listener);return()=>window.removeEventListener('hashchange',listener);},[]);
  function change(v){location.hash=v==='responder'?'responder':'rider';setView(v);}
  return <><Header view={view} change={change}/><div className="shell">
    {hasRider&&<div hidden={view!=='rider'}><Rider/></div>}
    {view==='responder'&&<Responder/>}
    <footer>RESCUE360 · Hackathon prototype <span>Fictional data only · Not an emergency service</span></footer>
  </div></>;
}
createRoot(document.getElementById('root')).render(<App/>);
if(import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('/sw.js').catch(()=>{});
