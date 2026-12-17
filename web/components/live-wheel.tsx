'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { wheelProducts, type State } from '@/lib/model';
import { wheelPalette, wheelProgress, wheelTextColor } from '@/lib/wheel-motion';
import { Gift, Pointer, RotateCw } from 'lucide-react';

export function LiveWheel({state,admin,busy,onSpin}:{state:State;admin:boolean;busy:boolean;onSpin:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),pointer=useRef<HTMLSpanElement>(null),[ended,setEnded]=useState('');
 const snapshot=state.draw?.products;
 const products=useMemo(()=>snapshot??wheelProducts(state.products,state.showSoldOut),[snapshot,state.products,state.showSoldOut]);
 const id=state.draw?.id,startedAt=state.draw?.startedAt,duration=state.draw?.duration,target=state.draw?.target,winner=state.draw?.productId,count=products.length;
 const ready=!admin&&!busy&&state.canSpin===true;
 useEffect(()=>{
  const node=canvas.current,ctx=node?.getContext('2d');if(!node||!ctx)return;
  ctx.clearRect(0,0,1000,1000);const slice=Math.PI*2/products.length;
  products.forEach((p,i)=>{
   const markSoldOut=admin && p.stock===0;
   const color=markSoldOut?'#586174':wheelPalette[i%wheelPalette.length];
   ctx.beginPath();ctx.moveTo(500,500);ctx.arc(500,500,494,i*slice-Math.PI/2,(i+1)*slice-Math.PI/2);ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#ffffff70';ctx.lineWidth=.8;ctx.stroke();
   ctx.save();ctx.translate(500,500);ctx.rotate((i+.5)*slice-Math.PI/2);ctx.fillStyle=wheelTextColor(color);ctx.font=`750 ${Math.max(3,Math.min(28,1900/products.length))}px Arial`;ctx.textAlign='right';ctx.textBaseline='middle';ctx.fillText(markSoldOut?p.name+' · habis':p.name,453,0,322);ctx.restore();
   const angle=i*slice-Math.PI/2;
   ctx.beginPath();ctx.arc(500+482*Math.cos(angle),500+482*Math.sin(angle),Math.min(4,900/products.length),0,Math.PI*2);ctx.fillStyle='#fff6cc';ctx.shadowColor='#13203d80';ctx.shadowBlur=3;ctx.fill();ctx.shadowBlur=0;
   if(id===ended&&p.id===winner){ctx.beginPath();ctx.arc(500,500,490,i*slice-Math.PI/2,(i+1)*slice-Math.PI/2);ctx.strokeStyle='#ffe784';ctx.lineWidth=9;ctx.stroke();}
  });
 },[products,id,ended,winner,admin]);
 useEffect(()=>{
  let frame=0,previous=performance.now(),lastSegment=-1,angle=0,velocity=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(!id||startedAt===undefined||duration===undefined||target===undefined){if(canvas.current)canvas.current.style.transform='rotate(0deg)';if(pointer.current)pointer.current.style.transform='translateX(-50%)';return;}
  const tick=(now:number)=>{
   const t=Math.max(0,Math.min(1,(Date.now()-startedAt)/duration)),rotation=reduced?(t===1?target:0):target*wheelProgress(t);
   if(canvas.current)canvas.current.style.transform=`rotate(${rotation}deg)`;
   const segment=Math.floor(rotation/360*count),dt=Math.min((now-previous)/1000,.032);previous=now;
   if(t>0&&t<1&&!reduced){
    // Each passing peg nudges the hinged pointer. Let it spring back between pegs.
    if(lastSegment>=0&&segment!==lastSegment) velocity=Math.max(-260,velocity-180);
    velocity+=(-440*angle-16*velocity)*dt;
    angle=Math.max(-22,Math.min(7,angle+velocity*dt));
    if(pointer.current)pointer.current.style.transform=`translateX(-50%) rotate(${angle}deg)`;
   }
   lastSegment=segment;
   if(t<1)frame=requestAnimationFrame(tick);
   else{if(pointer.current)pointer.current.style.transform='translateX(-50%) rotate(0deg)';setEnded(id);}
  };
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[id,startedAt,duration,target,count]);
 const spinning=!!id&&ended!==id;
 const soldOut=state.products.length>0;
 let hubLabel='Tunggu';
 if (state.draw) hubLabel=spinning?'Berputar…':'🎉';
 else if (!state.live) hubLabel='OFF';
 else if (admin) hubLabel='Preview';
 else if (busy) hubLabel='Sebentar…';

 return <div className="wheel-block">
   {products.length===0 ? <div className="stage-empty" role="status">
     <span><Gift size={38}/></span>
     <h3>{admin?(soldOut?'Semua hadiah habis':'Belum ada hadiah'):'Undian belum tersedia'}</h3>
     <p>{admin?(soldOut?'Isi kembali stok hadiah untuk membuka putaran berikutnya.':'Tambahkan hadiah di dashboard untuk mengisi roda undian.'):'Menunggu putaran berikutnya.'}</p>
   </div> : <button type="button" className={`wheel-shell-next ${ready?'ready':''} ${spinning?'wheel-in-motion':''}`} disabled={!ready} onClick={onSpin}>
     <span ref={pointer} className="wheel-pointer"><span/></span>
     <canvas ref={canvas} width={1000} height={1000} style={{width:'100%',height:'100%',borderRadius:'50%',willChange:spinning?'transform':'auto'}}/>
     <span className="wheel-center-next">
       {ready?<RotateCw aria-hidden="true" className="wheel-ready-icon"/>:<strong>{hubLabel}</strong>}
     </span>
     {ready&&<span className="wheel-start-cue">
       <Pointer className="wheel-tap-icon" aria-hidden="true"/>
       <span className="wheel-click-text">Klik roda untuk memutar</span>
       <span className="wheel-touch-text">Ketuk roda untuk memutar</span>
     </span>}
   </button>}
 </div>;
}
