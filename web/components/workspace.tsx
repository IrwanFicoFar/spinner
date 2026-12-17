'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Check, CircleHelp, Dices, Gift, History, LayoutDashboard, LockKeyhole, LogOut, Monitor, Radio, RotateCcw, Settings2, ShieldCheck, Sparkles, Trash2, Trophy, Users, Volume2, VolumeX, X } from 'lucide-react';
import { Logo } from './logo';
import { LiveWheel } from './live-wheel';
import { Button, Dropdown, EmptyState, Modal, Pagination, SearchBox } from './ui';
import { ProductEditor, PersonEditor } from './editors';
import { Collection, ParticipantPrizeRules } from './collection';
import { ScreenPairing, ScreenConnection } from './screen-pairing';
import { Maximize, Minimize } from 'lucide-react';
import { Confetti, usePartySound } from './celebration';
import { completedDraw, defaultResultMessage, eligible, roundOf, wonThisRound, type ResultMessage, type WorkspaceView, type State, type Person, type Product } from '@/lib/model';
import type { Command } from '@/lib/commands';

type Confirmation={title:string;description:string;button:string;command:Command;danger?:boolean};
type Tab='overview'|'products'|'participants'|'history';
const navigation=[{id:'overview',label:'Pusat kontrol',icon:LayoutDashboard},{id:'products',label:'Hadiah',icon:Gift},{id:'participants',label:'Peserta',icon:Users},{id:'history',label:'Riwayat',icon:History}] as const;
const initials=(name:string)=>name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();

export function Workspace({admin=false}:{admin?:boolean}) {
  const router=useRouter(),version=useRef(0),mutating=useRef(false),loading=useRef(false),randomTimer=useRef<ReturnType<typeof setInterval>|null>(null);
  const [state,setState]=useState<WorkspaceView|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[now,setNow]=useState(0);
  const [connectionError,setConnectionError]=useState('');
  const [tab,setTab]=useState<Tab>('overview'),[sheet,setSheet]=useState<'participants'|'history'|null>(null),[query,setQuery]=useState(''),[page,setPage]=useState(1);
  const [product,setProduct]=useState<Product|null>(null),[person,setPerson]=useState<Person|null>(null),[confirmation,setConfirmation]=useState<Confirmation|null>(null);
  const [toast,setToast]=useState(''),[randomName,setRandomName]=useState(''),[onboardMode,setOnboardMode]=useState<State['mode']>('participant');
  const [workspaceNameDraft,setWorkspaceNameDraft]=useState<string|null>(null);
  const dismissalKey=admin?'spinora.admin.dismissedResult':'spinora.screen.dismissedResult';
  const [dismissedResult,setDismissedResult]=useState(()=>{
    if(typeof window==='undefined')return '';
    try{return sessionStorage.getItem(dismissalKey)??'';}catch{return '';}
  });
  const [resultMessageDraft,setResultMessageDraft]=useState<Partial<ResultMessage>>({});
  const latestDraw=state?.draw??state?.recentResult;
  const sound=usePartySound(latestDraw);
  const [needsPairing,setNeedsPairing]=useState(false),[fullscreen,setFullscreen]=useState(false);
  const endpoint=admin?'/api/workspace':'/api/screen/workspace';
  useEffect(()=>{const changed=()=>setFullscreen(!!document.fullscreenElement);document.addEventListener('fullscreenchange',changed);return()=>document.removeEventListener('fullscreenchange',changed);},[]);
  async function toggleFullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{setError('Browser ini tidak mendukung layar penuh. Gunakan mode layar penuh dari menu browser.');}}
  const load=useCallback(async()=>{
    if(mutating.current||loading.current)return;
    loading.current=true;
    const current=++version.current;
    try {
      const response=await fetch(endpoint,{cache:'no-store'});
      if(response.status===401){if(admin)router.replace('/login');else{setNeedsPairing(true);setState(null);}return;}
      const data=await response.json();if(!response.ok)throw new Error(data.error);
      if(current===version.current){setState(data);setNeedsPairing(false);setConnectionError('');}
    }catch(e){if(current===version.current)setConnectionError(e instanceof Error?e.message:'Koneksi terputus. Mencoba menghubungkan kembali…');}
    finally{loading.current=false;}
  },[router,admin,endpoint]);
  useEffect(()=>{const first=setTimeout(()=>void load(),0),timer=setInterval(()=>void load(),1000),clock=setInterval(()=>setNow(Date.now()),200);return()=>{clearTimeout(first);clearInterval(timer);clearInterval(clock);if(randomTimer.current)clearInterval(randomTimer.current);};},[load]);
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),4000);return()=>clearTimeout(timer);},[toast]);

  async function send(command:Command,message?:string) {
    if(mutating.current)return false;mutating.current=true;version.current++;setBusy(true);setError('');
    try {
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(command)});
      if(response.status===401){if(admin)router.replace('/login');else{setNeedsPairing(true);setState(null);}return false;}
      const data=await response.json();if(!response.ok)throw new Error(data.error);
      setState(data);if(message)setToast(message);return true;
    }catch(e){setError(e instanceof Error?e.message:'Perubahan belum tersimpan. Silakan coba lagi.');return false;}
    finally{mutating.current=false;setBusy(false);}
  }

  if(!admin&&needsPairing)return <ScreenPairing onConnected={()=>{setNeedsPairing(false);void load();}}/>;
  if(!state)return <main className="studio-loading"><Logo/><div className="loading-orbit"><Sparkles/></div><h2>{connectionError?'Belum terhubung':'Menyiapkan panggung Anda…'}</h2><p>{connectionError||'Sebentar, kami sedang membuka workspace.'}</p>{connectionError&&<Button onClick={()=>void load()}>Coba lagi</Button>}</main>;
  const locked=busy||!!state.draw||!!randomName;
  const reveal=admin||state.control==='public';
  const selected=state.participants.find(p=>p.id===state.selected),available=state.participants.filter(p=>eligible(state,p).length);
  const filtered=available.filter(p=>p.name.toLowerCase().includes(query.toLowerCase())),pages=Math.max(1,Math.ceil(filtered.length/8)),current=Math.min(page,pages);
  const result=latestDraw?.id===dismissedResult?null:completedDraw(latestDraw,now);
  const dismissResult=()=>{
    if(!result)return;
    setDismissedResult(result.id);
    try{sessionStorage.setItem(dismissalKey,result.id);}catch{/* Storage can be disabled. */}
  };
  const resultMessage=state.resultMessage??defaultResultMessage;
  const resultTitle=resultMessageDraft.title??resultMessage.title;
  const resultDescription=resultMessageDraft.description??resultMessage.description;
  const canSaveResultMessage=!locked&&!!resultTitle.trim()&&!!resultDescription.trim()&&(
    resultTitle.trim()!==resultMessage.title||resultDescription.trim()!==resultMessage.description
  );
  const activeTab=state.mode==='general'&&tab==='participants'?'overview':tab;
  const round=roundOf(state);
  const totalStock=state.products.reduce((sum,p)=>sum+p.stock,0);
  const workspaceName=workspaceNameDraft??state.name;
  const canRenameWorkspace=!locked&&workspaceName.trim()!==''&&workspaceName.trim()!==state.name;
  const settings=(values:Omit<Extract<Command,{type:'settings'}>,'type'>)=>void send({type:'settings',...values},'Pengaturan tersimpan');
  const newProduct=()=>setProduct({id:'',name:'',icon:'🎁',stock:1});
  const newPerson=()=>setPerson({id:'',name:'',mode:'exclude',productIds:[]});
  const openParticipants=()=>{setQuery('');setPage(1);setSheet('participants');};
  const choose=async(id:string)=>{const chosen=available.find(p=>p.id===id);if(await send({type:'select',id},reveal&&chosen?`${chosen.name} siap diundi`:undefined))setSheet(null);};
  function randomParticipant(){
    if(!available.length||locked)return;
    sound.activate();
    let tick=0;setRandomName(available[0].name);
    randomTimer.current=setInterval(()=>{
      const candidate=available[crypto.getRandomValues(new Uint32Array(1))[0]%available.length];setRandomName(candidate.name);sound.shuffle();
      if(++tick>=16){clearInterval(randomTimer.current!);randomTimer.current=null;setRandomName('');void choose(candidate.id);}
    },90);
  }
  function requestDelete(kind:'product'|'participant',ids:string[]){
    const label=kind==='product'?'hadiah':'peserta';
    setConfirmation({title:`Hapus ${ids.length} ${label}?`,description:`${ids.length} ${label} yang dipilih akan dihapus permanen. Riwayat pemenang tetap tersimpan. Tindakan ini tidak bisa dibatalkan.`,button:`Ya, hapus ${label}`,danger:true,command:{type:'bulkDelete',kind,ids}});
  }
  const historyContent=<div className="history-list">{[...state.history].reverse().map((draw,index)=><div className="history-item" key={draw.id}><span className="history-number">{String(state.history.length-index).padStart(2,'0')}</span><span className="item-icon">{draw.icon}</span><div className="item-copy"><strong>{draw.productName}</strong><small>{draw.participantId?`${draw.participantName} · Ronde ${roundOf(draw)}`:'Undian hadiah'}</small></div><time>{new Date(draw.startedAt).toLocaleString('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</time></div>)}{!state.history.length&&<EmptyState icon={<Trophy/>} title="Cerita pemenang dimulai di sini" description="Setiap hasil undian akan tersimpan otomatis, lengkap dengan hadiah dan waktu undian."/>}</div>;
  const participantCard=<div className="participant-focus"><div className="section-caption"><Users size={16}/>PESERTA BERIKUTNYA · RONDE {round}</div><div className="participant-identity"><span className={`large-avatar ${randomName?'is-shuffling':''}`}>{randomName?<Dices/>:selected?initials(selected.name):'?'}</span><div><h3 aria-live="polite">{randomName||selected?.name||'Siapa yang beruntung?'}</h3><p>{randomName?'Sedang mengacak nama…':selected?'Sudah dipilih. Siap menunggu roda berputar.':'Pilih peserta terlebih dahulu sebelum memutar.'}</p></div></div><div className="participant-actions"><Button onClick={openParticipants} disabled={locked}><Users size={17}/>Pilih peserta</Button><Button variant="secondary" onClick={randomParticipant} disabled={locked||!available.length}><Dices size={17}/>Acak nama</Button></div><small>{available.length} peserta tersedia · {state.advance==='manual'?'Pemilihan manual':'Lanjut otomatis setelah roda berhenti'}</small>
    <div className="participant-round">
      <Button variant="secondary" disabled={locked} onClick={()=>void send({type:'startRound',round:round+1},`Ronde ${round+1} dimulai`)}><RotateCcw size={16}/>Mulai ronde baru</Button>
      <small>Semua peserta mendapat giliran baru. Riwayat hadiah tetap tersimpan.</small>
    </div>
  </div>;

  return <div className={`studio ${admin?'studio-admin':'studio-public'}`} onPointerDown={sound.activate} onKeyDown={sound.activate}>
    {admin&&<aside className="studio-sidebar"><Logo/><div className="workspace-label"><span className="workspace-avatar">{initials(state.name)}</span><div><b>{state.name}</b><small>Workspace Anda</small></div></div><p className="nav-caption">RUANG ACARA</p><nav>{navigation.filter(item=>state.mode!=='general'||item.id!=='participants').map(item=><button key={item.id} aria-label={item.label} aria-current={activeTab===item.id?'page':undefined} className={activeTab===item.id?'active':''} onClick={()=>setTab(item.id)}><item.icon size={19}/><span>{item.label}</span>{item.id==='products'&&<b>{state.products.length}</b>}{item.id==='participants'&&<b>{state.participants.length}</b>}</button>)}</nav><div className="sidebar-tip"><Sparkles size={23}/><b>Momen kecil.<br/>Sorak yang besar.</b><p>Siapkan hadiah, pilih peserta, dan biarkan kejutannya dimulai.</p><p>Gunakan menu Hubungkan layar untuk menyiapkan panggung.</p></div><button className="sidebar-logout" onClick={()=>void signOut({callbackUrl:'/login'})}><LogOut size={17}/>Keluar akun</button></aside>}
    <main className="studio-main"><header className="studio-topbar">{admin?<div className="breadcrumb">Workspace <span>/</span> <b>{navigation.find(item=>item.id===activeTab)?.label}</b></div>:<Logo/>}<div className="topbar-actions"><span className="connection-label"><i/>{connectionError?'Menghubungkan…':'Tersinkron'}</span>{admin?<ScreenConnection/>:<Button variant="secondary" aria-label={fullscreen?'Keluar layar penuh':'Layar penuh'} onClick={()=>void toggleFullscreen()}>{fullscreen?<Minimize size={17}/>:<Maximize size={17}/>}</Button>}<span className="topbar-avatar">{initials(state.name)}</span></div></header>
      {(error||connectionError)&&<div className="studio-error" role="alert"><CircleHelp size={19}/><span>{error||connectionError}</span><Button variant="ghost" aria-label="Tutup pesan" onClick={()=>{setError('');setConnectionError('');}}><X size={17}/></Button></div>}
      {!state.onboarded&&!admin?<section className="onboarding-studio"><Monitor size={32}/><h1>Menunggu admin menyiapkan acara.</h1><p>Layar sudah terhubung. Panggung akan siap setelah pengaturan awal selesai.</p></section>:!state.onboarded?<section className="onboarding-studio"><span className="welcome-icon"><Sparkles/></span><p className="section-caption">SELAMAT DATANG DI SPINORA</p><h1>Acara hebat dimulai<br/>dari sini<span>.</span></h1><p>Atur ruang undian Anda. Sisanya, kita siapkan bersama.</p><form onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);void send({type:'settings',name:String(form.get('name')),mode:onboardMode,onboarded:true});}}><label className="ui-field">Nama company atau acara<input name="name" defaultValue={state.name} placeholder="Misalnya: Gathering Tim Kreatif" required maxLength={100}/></label><div className="mode-cards">{[{value:'general',icon:Gift,title:'Hadiah saja',description:'Klik roda dan temukan hadiahnya.'},{value:'participant',icon:Users,title:'Hadiah + peserta',description:'Atur siapa mendapat hadiah apa.'}].map(option=><button type="button" aria-pressed={onboardMode===option.value} key={option.value} onClick={()=>setOnboardMode(option.value as State['mode'])}><option.icon/><b>{option.title}</b><span>{option.description}</span>{onboardMode===option.value&&<Check className="mode-check" size={16}/>}</button>)}</div><Button type="submit" disabled={busy}>Buat ruang undian<ArrowRight size={18}/></Button></form></section>:<>
      {admin&&<div className="page-heading"><div><p className="section-caption">LET’S MAKE SOME HAPPY MOMENTS</p><h1>{activeTab==='overview'?'Panggung kebahagiaan.':activeTab==='products'?'Hadiah yang bikin senyum.':activeTab==='participants'?'Setiap nama, satu kesempatan.':'Momen yang sudah dirayakan.'}</h1><p>{activeTab==='overview'?'Semua yang Anda butuhkan untuk undian yang lancar, dalam satu tempat.':activeTab==='products'?'Kelola hadiah dan stok. Siapkan kejutan yang tak terlupakan.':activeTab==='participants'?'Kelola daftar nama untuk meramaikan acara Anda.':'Lihat kembali siapa yang beruntung dan hadiah yang dibawa pulang.'}</p></div><span className="heading-spark">✳</span></div>}
      {admin&&activeTab==='products'&&<Collection key="products" kind="product" rows={state.products.map(p=>({id:p.id,name:p.name,icon:p.icon,detail:'Hadiah undian',badge:`${p.stock} tersedia`}))} locked={locked} onAdd={newProduct} onEdit={id=>setProduct(state.products.find(p=>p.id===id)!)} onDelete={ids=>requestDelete('product',ids)}/>}
      {admin&&activeTab==='participants'&&<Collection key="participants" kind="participant" rows={state.participants.map(p=>({id:p.id,name:p.name,icon:initials(p.name),detail:<ParticipantPrizeRules person={p} products={state.products}/>,badge:wonThisRound(state,p.id)?'Sudah menang di ronde ini':'Terdaftar'}))} locked={locked} onAdd={newPerson} onEdit={id=>setPerson(state.participants.find(p=>p.id===id)!)} onDelete={ids=>requestDelete('participant',ids)}/>}
      {admin&&activeTab==='history'&&<section className="studio-card"><div className="card-heading"><div><h2>Daftar pemenang</h2><p>Disimpan otomatis untuk setiap putaran.</p></div><span className="soft-badge">{state.history.length} momen</span></div>{historyContent}</section>}
      {(!admin||activeTab==='overview')&&<>
        {admin&&<div className="stats-grid">{[{icon:Gift,label:'Hadiah tersedia',value:totalStock,color:'peach',tab:'products'},{icon:Users,label:'Peserta siap diundi',value:available.length,color:'lavender',tab:'participants'},{icon:Trophy,label:'Momen kemenangan',value:state.history.length,color:'mint',tab:'history'}].filter(item=>state.mode==='participant'||item.tab!=='participants').map(item=><button className={`stat-card ${item.color}`} key={item.label} onClick={()=>setTab(item.tab as Tab)}><span className="stat-icon"><item.icon size={23}/></span><div><small>{item.label}</small><strong>{item.value}<span>{item.tab==='history'?'dirayakan':item.tab==='products'?'stok hadiah':'peserta'}</span></strong></div><ArrowUpRight size={19}/></button>)}</div>}
        <div className={admin?'control-layout':'public-stage'}><section className="studio-card stage-card"><div className="card-heading"><div><span className="section-caption"><Monitor size={15}/>{admin?'LIVE PREVIEW':'PANGGUNG UNDIAN'}</span><h2>{admin?'Sorotan acara':state.name}</h2></div><span className={`status-pill ${state.live?'live':'off'}`}><i/>{state.live?'LIVE':'OFF'}</span></div>
          <div className="stage-art"><span className="stage-decoration deco-one">✦</span><span className="stage-decoration deco-two">✳</span><span className="stage-decoration deco-three">＋</span><LiveWheel state={state} admin={admin} busy={busy||!!randomName} onSpin={()=>void send({type:'spin',round,requestId:crypto.randomUUID(),participantId:state.selected})}/>
            {admin&&!state.live&&<div className="stage-off-cover"><span><LockKeyhole size={26}/></span><h3>Panggung siap dibuka?</h3><p>Aktifkan LIVE agar roda bisa diputar<br/>dari halaman spinner.</p><Button disabled={busy} onClick={()=>settings({live:true})}><Radio size={17}/>Buka panggung · LIVE</Button><small>Anda memegang kendali acara.</small></div>}
          </div><div className="stage-footer">{(admin||(!state.canSpin&&totalStock>0))&&<span role="status"><ShieldCheck size={15}/>{admin?'Preview mengikuti putaran di halaman spinner':!state.live?'Menunggu admin membuka panggung':state.draw?'Nikmati kejutannya…':state.mode==='participant'&&!state.selected?'Menunggu peserta dipilih':'Tidak ada hadiah yang sesuai untuk peserta ini'}</span>}{admin&&state.live&&<Button variant="ghost" disabled={busy} onClick={()=>settings({live:false})}>Jadikan OFF</Button>}</div>
          {!admin&&reveal&&state.mode==='participant'&&<div className="public-controls"><Button variant="secondary" onClick={openParticipants} disabled={locked}><Users size={17}/>{selected?.name||'Pilih peserta'}</Button><Button variant="ghost" onClick={()=>setSheet('history')}><History size={17}/>Riwayat</Button></div>}
        </section>
        {admin&&<aside className="control-aside">{state.mode==='participant'&&participantCard}<section className="studio-card settings-card"><div className="card-heading"><div><h2><Settings2 size={19}/>Atur alur acara</h2><p>Sesuai kebutuhan, tanpa ribet.</p></div></div>
          <form className="workspace-name-form" onSubmit={async event=>{
            event.preventDefault();
            if(!canRenameWorkspace)return;
            const saved=await send({type:'settings',name:workspaceName.trim()},'Nama workspace disimpan');
            if(saved)setWorkspaceNameDraft(null);
          }}>
            <label className="ui-field">Nama workspace
              <input name="workspaceName" value={workspaceName} onChange={event=>setWorkspaceNameDraft(event.target.value)} disabled={locked} required maxLength={100}/>
            </label>
            <Button type="submit" variant="secondary" disabled={!canRenameWorkspace}>Simpan nama</Button>
          </form>
          <form className="result-message-form" onSubmit={async event=>{
            event.preventDefault();
            if(!canSaveResultMessage)return;
            const saved=await send({type:'settings',resultMessage:{
              title:resultTitle.trim(),
              description:resultDescription.trim(),
            }},'Teks popup hasil disimpan');
            if(saved)setResultMessageDraft({});
          }}>
            <h3>Popup hasil undian</h3>
            <label className="ui-field">Judul popup
              <input value={resultTitle} onChange={event=>setResultMessageDraft({...resultMessageDraft,title:event.target.value})} disabled={locked} required maxLength={100}/>
            </label>
            <label className="ui-field">Deskripsi popup
              <textarea value={resultDescription} onChange={event=>setResultMessageDraft({...resultMessageDraft,description:event.target.value})} disabled={locked} required maxLength={400} rows={3}/>
            </label>
            <Button type="submit" variant="secondary" disabled={!canSaveResultMessage}>Simpan teks popup</Button>
          </form>
          <Dropdown label="Jenis undian" value={state.mode} disabled={locked} options={[{value:'general',label:'🎁  Hadiah saja'},{value:'participant',label:'🎉  Hadiah + peserta'}]} onChange={mode=>setConfirmation({title:'Ubah jenis undian?',description:'Alur pemilihan peserta akan berubah dan peserta aktif dikosongkan. Hadiah, peserta, dan riwayat tetap tersimpan.',button:'Ubah jenis undian',command:{type:'settings',mode:mode as State['mode']}})}/>
          <Dropdown label="Hadiah yang stoknya habis" value={state.showSoldOut?'show':'hide'} disabled={locked} options={[{value:'hide',label:'Sembunyikan dari roda'},{value:'show',label:'Tetap tampilkan di roda'}]} onChange={value=>settings({showSoldOut:value==='show'})}/>
          <p className="field-hint">Hanya hadiah yang masih tersedia yang bisa dimenangkan. Putaran berhenti jika semua stok habis.</p>
          {state.mode==='participant'&&<><Dropdown label="Pilih peserta dari" value={state.control} disabled={locked} options={[{value:'admin',label:'Dashboard admin saja'},{value:'public',label:'Admin & halaman spinner'}]} onChange={control=>settings({control:control as State['control']})}/><p className="field-hint">{state.control==='admin'?'Nama peserta dan riwayat disembunyikan di panggung.':'Nama peserta dan riwayat juga terlihat di panggung.'}</p><Dropdown label="Setelah roda berhenti" value={state.advance} disabled={locked} options={[{value:'manual',label:'Pilih peserta secara manual'},{value:'auto',label:'Pilih peserta berikutnya otomatis'}]} onChange={advance=>settings({advance:advance as State['advance']})}/><p className="field-hint">Roda tetap perlu diklik untuk memulai setiap putaran.</p></>}</section><div className="help-note"><CircleHelp size={19}/><p><b>Alur singkatnya</b>Siapkan hadiah → pilih peserta → buka LIVE → putar dari panggung.</p></div></aside>}
        </div>
        {admin&&state.history.length>0&&<section className="latest-winner"><span>🎉</span><div><small>MOMEN TERAKHIR</small><b>{state.history.at(-1)?.participantName}</b><p>Memenangkan {state.history.at(-1)?.productName}</p></div><Button variant="ghost" onClick={()=>setTab('history')}>Lihat riwayat<ArrowRight size={16}/></Button></section>}
      </>}
      </>}
      {admin&&<footer className="studio-footer"><span>Made for happy moments.</span><span>Spinora <Sparkles size={12}/></span></footer>}
    </main>
    <div className="sound-control"><Button variant="secondary" aria-label={sound.enabled?'Matikan suara':'Aktifkan suara'} aria-pressed={sound.enabled} onClick={sound.toggle}>{sound.enabled?<Volume2 size={16}/>:<VolumeX size={16}/>}<span>{sound.enabled?'Suara aktif':'Suara mati'}</span></Button></div>
    <Confetti draw={result}/>
    {product&&!result&&<ProductEditor product={product} busy={busy||!!state.draw} onClose={()=>setProduct(null)} onSave={value=>send({type:'product',product:value},'Hadiah berhasil disimpan')}/>}
    {person&&!result&&<PersonEditor person={person} products={state.products} busy={busy||!!state.draw} onClose={()=>setPerson(null)} onSave={value=>send({type:'participant',person:value},'Peserta berhasil disimpan')}/>}
    <Modal open={!!confirmation&&!result} onClose={()=>setConfirmation(null)} locked={busy} title={confirmation?.title||'Konfirmasi'} description={confirmation?.description||''}>
      <div className={`confirmation-art ${confirmation?.danger?'danger':''}`}>{confirmation?.danger?<Trash2 size={30}/>:<Settings2 size={30}/>}</div><p className="confirmation-note">Periksa pilihan Anda sebelum melanjutkan.</p><footer className="modal-actions"><Button variant="secondary" disabled={busy} onClick={()=>setConfirmation(null)}>Batal</Button><Button variant={confirmation?.danger?'danger':'primary'} disabled={busy||!!state.draw} onClick={async()=>{if(confirmation&&await send(confirmation.command,'Perubahan berhasil disimpan'))setConfirmation(null);}}>{busy?'Memproses…':confirmation?.button}</Button></footer>
    </Modal>
    <Modal open={sheet==='participants'&&reveal&&!result} sheet onClose={()=>{if(!randomName)setSheet(null);}} locked={busy||!!randomName} title="Siapa yang beruntung berikutnya?" description={`${available.length} peserta tersedia. Pilih nama atau biarkan kami mengacaknya.`}>
      <div className="picker-tools"><SearchBox placeholder="Cari nama peserta…" value={query} onChange={value=>{setQuery(value);setPage(1);}}/><Button disabled={locked||!available.length} onClick={randomParticipant}><Dices size={17}/>Acak nama</Button></div>
      {randomName?<div className="random-reveal"><Dices size={40}/><span>MENGACAK PESERTA</span><strong aria-live="polite">{randomName}</strong></div>:<div className="participant-grid">{filtered.slice((current-1)*8,current*8).map(p=><button disabled={locked} key={p.id} onClick={()=>void choose(p.id)} className={selected?.id===p.id?'chosen':''}><span className="person-avatar">{initials(p.name)}</span><div><b>{p.name}</b><small>Siap mengikuti undian</small></div>{selected?.id===p.id?<Check size={18}/>:<ArrowDownRight size={18}/>}</button>)}</div>}
      {!filtered.length&&<EmptyState icon={<Users/>} title="Tidak ada peserta tersedia" description={query?'Coba kata pencarian lain.':'Tambahkan peserta dan periksa aturan hadiahnya di dashboard.'}/>}
      <Pagination page={current} total={pages} onChange={setPage}/>
    </Modal>
    <Modal open={sheet==='history'&&reveal&&!result} sheet onClose={()=>setSheet(null)} title="Momen kemenangan" description="Hadiah dan peserta yang telah memenangkan undian.">{historyContent}</Modal>
    <Modal open={!!result} onClose={dismissResult} title={resultMessage.title} description={resultMessage.description}>
      {result&&<div className="winner-celebration"><div className="celebration-stars" aria-hidden="true">✦ <span>✳</span> ✦</div><span className="winner-gift">{result.icon}</span>{reveal&&result.participantId&&<p>Selamat, {result.participantName}!</p>}<h2>{result.productName}</h2><Button onClick={dismissResult}><Sparkles size={18}/>Tutup</Button></div>}
    </Modal>
    {toast&&<div className="studio-toast" role="status"><span><Check size={16}/></span>{toast}<Button variant="ghost" aria-label="Tutup notifikasi" onClick={()=>setToast('')}><X size={15}/></Button></div>}
  </div>;
}
