import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { finishElapsedDraw } from './engine';
import { celebrationResult, eligible, roundOf, wheelProducts, type Draw, type Product, type WorkspaceView, type State } from './model';
import type { Command } from './commands';

export const SCREEN_COOKIE='spinora_screen';
export const SCREEN_SESSION_MS=12*60*60*1000;
export const PAIR_CODE_MS=10*60*1000;
export function hashSecret(value:string){return createHash('sha256').update(value).digest('hex');}
export function pairingCode(){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return Array.from(randomBytes(12),byte=>alphabet[byte&31]).join('');}
export function normalizeCode(value:string){return value.replace(/[\s-]/g,'').toUpperCase();}
export function newScreenToken(){return randomBytes(32).toString('base64url');}
export function validScreenToken(state:State,token:string,now=Date.now()){
  const access=state.screenAccess;
  if(!access?.tokenHash||!access.expiresAt||access.expiresAt<=now)return false;
  const expected=Buffer.from(access.tokenHash,'hex'),actual=Buffer.from(hashSecret(token),'hex');
  return expected.length===actual.length&&timingSafeEqual(expected,actual);
}
export function screenCommandAllowed(state:State,command:Command){
  return command.type==='spin'||command.type==='confirm'||(command.type==='select'&&state.mode==='participant'&&state.control==='public');
}
export function adminView(state: State, now = Date.now()): WorkspaceView {
  const {screenAccess, ...view} = state;
  void screenAccess;
  finishElapsedDraw(view, now);
  const lastDraw = view.history.at(-1);
  const recentResult = !view.draw && lastDraw && roundOf(lastDraw) === roundOf(view) ? celebrationResult(lastDraw, now) : null;
  return {...view, recentResult};
}
// The screen uses one entry per visible slice. A uniform display quantity keeps
// older screen clients compatible without sending inventory counts to the browser.
function screenProducts(products: Product[]) {
  return products.map(product => ({...product, stock:1}));
}

export function screenView(state: State, now = Date.now()): WorkspaceView {
  const view = adminView(state, now);
  const publicParticipants = view.mode === 'participant' && view.control === 'public';
  const redactDraw = (draw: Draw): Draw => ({
    ...draw,
    products:screenProducts(draw.products),
    participantName:publicParticipants?draw.participantName:'',
    participantId:publicParticipants?draw.participantId:'',
  });
  return {...view,
    products:screenProducts(wheelProducts(view.products,view.showSoldOut)),
    canSpin:view.onboarded&&view.live&&!view.draw&&eligible(view,view.participants.find(p=>p.id===view.selected)).length>0,
    participants:publicParticipants?view.participants.filter(p=>eligible(view,p).length).map(p=>({...p,mode:'exclude',productIds:[]})):[],
    history:publicParticipants?view.history.map(redactDraw):[],
    draw:view.draw?redactDraw(view.draw):null,
    recentResult:view.recentResult?redactDraw(view.recentResult):null,
  };
}
