export type Product = { id:string; name:string; icon:string; stock:number };
export type Person = { id:string; name:string; mode:'include'|'exclude'; productIds:string[] };
export type Draw = { id:string; round?:number; participantId:string; participantName:string; productId:string; productName:string; icon:string; startedAt:number; duration:number; target:number; products:Product[] };
export type ScreenAccess = { codeHash?:string; codeExpiresAt?:number; tokenHash?:string; expiresAt?:number };
export type State = { name:string; round?:number; mode:'general'|'participant'; control:'public'|'admin'; advance:'manual'|'auto'; live:boolean; showSoldOut?:boolean; resultMessage?:ResultMessage; onboarded:boolean; selected:string; products:Product[]; participants:Person[]; history:Draw[]; draw:Draw|null; screenAccess?:ScreenAccess; canSpin?:boolean };
export type WorkspaceView = State & { recentResult: Draw | null };

export type ResultMessage = { title: string; description: string };
export const defaultResultMessage: ResultMessage = {
  title: 'Saatnya merayakan!',
  description: 'Hadiah sudah tersimpan di riwayat undian.',
};

export function completedDraw(draw: Draw | null | undefined, now: number) {
  return draw && now >= draw.startedAt + draw.duration ? draw : null;
}

export function wheelProducts(products: Product[], showSoldOut = false): Product[] {
  if (showSoldOut && products.some(product => product.stock > 0)) return products;
  return products.filter(product => product.stock > 0);
}

// Existing workspaces and draws belong to the first round.
export function roundOf(record: { round?: number }) {
  return record.round ?? 1;
}

export function wonThisRound(state: State, participantId: string) {
  return state.history.some(draw => draw.participantId === participantId && roundOf(draw) === roundOf(state));
}

export function eligible(state: State, person?: Person) {
  if (state.mode === 'general') return state.products.filter(product => product.stock > 0);
  if (!person || wonThisRound(state, person.id)) return [];
  return state.products.filter(product => product.stock > 0 && person.productIds.includes(product.id) === (person.mode === 'include'));
}
