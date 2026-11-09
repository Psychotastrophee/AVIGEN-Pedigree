import {useEffect,useState} from 'react';
import {Bird as BirdIcon} from 'lucide-react';
import {photoUrl} from '../lib/api';
import './BirdArtwork.css';

type BirdVisual={
 id?:string|null;name?:string|null;color?:string|null;pattern?:string|null;
 sex?:string|null;ringNumber?:string|null;
 images?:Array<{id:string;alt?:string|null;isPrimary?:boolean|null}>|null;
};
const ILLUSTRATIONS=['blue-bar','blue-check','pied','silver','red','dark'] as const;
function stableIndex(key:string){let hash=2166136261;for(let i=0;i<key.length;i++){hash^=key.charCodeAt(i);hash=Math.imul(hash,16777619);}return (hash>>>0)%ILLUSTRATIONS.length;}
/** Matches only explicit appearance data. An unknown appearance gets a generic illustrative thumbnail, never a claimed color match. */
export function representativeImage(bird:BirdVisual):string {
 const traits=[bird.color,bird.pattern].filter(Boolean).join(' ').trim().toLowerCase();
 const unknown=!traits||/^(unknown|unverified|unspecified|not recorded|n\/?a|none|other|color unspecified)$/i.test(traits);
 if(!unknown){
  if(/silver|dilut|pale|khaki/.test(traits))return '/illustrations/silver.webp';
  if(/recessive red|ash.?red|\bred\b|brown|chocolate|mealy/.test(traits))return '/illustrations/red.webp';
  if(/pied|white|grizzle|fleck|mottle/.test(traits))return '/illustrations/pied.webp';
  if(/black|dark|zwart/.test(traits))return '/illustrations/dark.webp';
  if(/check|checker|chequer/.test(traits))return '/illustrations/blue-check.webp';
  if(/blue|bar|grey|gray/.test(traits))return '/illustrations/blue-bar.webp';
 }
 // These are generic visuals, chosen consistently by record identity (not a genetic prediction).
 return `/illustrations/${ILLUSTRATIONS[stableIndex(bird.ringNumber||bird.id||bird.name||'unknown') ]}.webp`;
}
/** Shows a genuine uploaded photo when available; otherwise an explicitly labeled illustrative pigeon. */
export function BirdArtwork({bird,showLabel=true}:{bird:BirdVisual;showLabel?:boolean}){
 const uploaded=bird.images?.find(i=>i.isPrimary)??bird.images?.[0];
 const [badUpload,setBadUpload]=useState(false);
 const [badReference,setBadReference]=useState(false);
 useEffect(()=>{setBadUpload(false);setBadReference(false);},[uploaded?.id,bird.id,bird.ringNumber,bird.color,bird.pattern]);
 const isActual=Boolean(uploaded&&!badUpload);
 const fallback=representativeImage(bird);
 const imageSrc=isActual?photoUrl(uploaded!.id):fallback;
 const noAsset=!isActual&&badReference;
 return <div className={`av-bird-artwork ${isActual?'av-bird-artwork-photo':'av-bird-artwork-reference'}`}>
  {!noAsset?<img key={imageSrc} loading="lazy" src={imageSrc} alt={isActual?(uploaded?.alt||`Uploaded photo of ${bird.name||bird.ringNumber||'bird'}`):`Illustrative racing pigeon; not a verified photograph of ${bird.name||bird.ringNumber||'this bird'}`} onError={()=>{if(isActual)setBadUpload(true);else setBadReference(true);}}/>:
   <div className="av-artwork-placeholder"><BirdIcon size={53} strokeWidth={1.15} aria-hidden="true"/><span>ILLUSTRATIVE BIRD</span></div>}
  {showLabel&&!isActual&&<span className="av-bird-artwork-label">Illustrative · not this bird</span>}
 </div>;
}
