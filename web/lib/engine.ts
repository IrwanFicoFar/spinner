import { randomInt } from 'node:crypto';
import type { State } from './model';
import { eligible, roundOf, wheelProducts } from './model';
import type { Command } from './commands';
import { isPristineDemoState } from './seed';
export class DrawError extends Error {}

function selectNextParticipant(state: State) {
  state.selected = state.advance === 'auto'
    ? state.participants.find(person => eligible(state, person).length)?.id ?? ''
    : '';
}
// The outcome and stock are already committed by spin. Only release the turn here.
export function finishElapsedDraw(state: State, now: number) {
  if (!state.draw || now < state.draw.startedAt + state.draw.duration) return false;
  state.draw = null;
  if (state.mode === 'participant') selectNextParticipant(state);
  return true;
}

export function execute(s:State,c:Command,now=Date.now()):State {
 finishElapsedDraw(s,now);
 if(c.type==='spin' && s.history.some(d=>d.id===c.requestId)) return s;
 const busy=s.draw!==null;
 if(busy && c.type!=='confirm' && !(c.type==='settings' && Object.keys(c).every(k=>['type','live'].includes(k)))) throw new DrawError('Selesaikan putaran sebelumnya dahulu.');
 if(c.type==='settings') {
  if(c.mode && c.mode!==s.mode) s.selected='';
  if(c.advance==='manual') s.selected='';
  const {type,...settings}=c; void type; Object.assign(s,settings);
 }
 if(c.type==='startRound') {
  if(s.mode!=='participant') throw new DrawError('Ronde baru tersedia untuk undian dengan peserta.');
  const current=roundOf(s);
  if(c.round<=current) return s;
  if(c.round!==current+1) throw new DrawError('Ronde sudah berubah. Periksa kembali ronde saat ini.');
  s.round=c.round;
  selectNextParticipant(s);
 }
 if(c.type==='select') {
  if(c.id && !s.participants.some(p=>p.id===c.id&&eligible(s,p).length)) throw new DrawError('Peserta tidak tersedia.');
  s.selected=c.id;
 }
 if(c.type==='product') {const i=s.products.findIndex(p=>p.id===c.product.id);if(i<0)s.products.push(c.product);else s.products[i]=c.product;}
 if(c.type==='participant') {
  if(c.person.productIds.some(id=>!s.products.some(p=>p.id===id))) throw new DrawError('Hadiah aturan tidak ditemukan.');
  const i=s.participants.findIndex(p=>p.id===c.person.id);if(i<0)s.participants.push(c.person);else s.participants[i]=c.person;
 }
 if(c.type==='delete') {if(c.kind==='product'){s.products=s.products.filter(p=>p.id!==c.id);s.participants.forEach(p=>p.productIds=p.productIds.filter(id=>id!==c.id));}else{s.participants=s.participants.filter(p=>p.id!==c.id);if(s.selected===c.id)s.selected='';}}
 if(c.type==='bulkDelete') {
  const ids=new Set(c.ids);
  if(c.kind==='product'){
   s.products=s.products.filter(p=>!ids.has(p.id));
   s.participants.forEach(p=>p.productIds=p.productIds.filter(id=>!ids.has(id)));
  }else{
   s.participants=s.participants.filter(p=>!ids.has(p.id));
   if(ids.has(s.selected))s.selected='';
  }
 }
 if(c.type==='clearDemo') {
  if(!isPristineDemoState(s))throw new DrawError('Data sudah berubah atau memiliki riwayat sehingga tidak dapat dibersihkan sebagai demo.');
  s.products=[];s.participants=[];s.selected='';
 }
 if(c.type==='spin') {
  if(!s.onboarded || !s.live) throw new DrawError('Spinner sedang OFF.');
  const person=s.participants.find(p=>p.id===s.selected);
  if(s.mode==='participant' && (!person || c.participantId!==s.selected)) throw new DrawError('Peserta berubah. Pilih dan periksa peserta kembali.');
  if(c.round!==undefined && c.round!==roundOf(s)) throw new DrawError('Ronde sudah berubah. Putar kembali pada ronde saat ini.');
  const pool=eligible(s,person);if(!pool.length)throw new DrawError('Tidak ada hadiah yang sesuai.');
  const products=wheelProducts(s.products,s.showSoldOut).map(p=>({...p})), product=pool[randomInt(pool.length)];
  const index=products.findIndex(p=>p.id===product.id);
  s.draw={id:c.requestId,round:roundOf(s),participantId:person&&s.mode==='participant'?person.id:'',participantName:person&&s.mode==='participant'?person.name:'Undian umum',productId:product.id,productName:product.name,icon:product.icon,startedAt:now+800,duration:6000,target:2160+360-(index+.5)*360/products.length,products};
  product.stock--;s.history.push(s.draw);
  if(s.mode==='participant')s.selected='';
 }
 // Older screens can still acknowledge a finished turn.
 if(c.type==='confirm' && s.draw?.id===c.id) throw new DrawError('Roda masih berputar.');
 return s;
}
