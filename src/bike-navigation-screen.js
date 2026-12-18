import { osmCorridor } from './data/osm-corridor.js';
import { roadFor } from './journey.js';
import { parking, roomById } from './data.js';

// A second rendering of the app's actual cached OSM data and selected route.
// No external map image, approximate decorative grid, or commercial texture.
export function createBikeMapCanvas({from='E302',to='A.201',lang='vi'}={}) {
  const campus=roomById(from)?.campus||from;
  const dest=roomById(to)?.campus||to;
  const a=['A','E'].includes(campus)?campus:'E',b=dest!==a&&['A','E'].includes(dest)?dest:a==='E'?'A':'E';
  const route=roadFor('ebike',a,b,{});
  const canvas=document.createElement('canvas');canvas.width=600;canvas.height=1050;
  const ctx=canvas.getContext('2d');
  if(!ctx)return canvas;
  const coords=route.geometry.coordinates;
  const xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1]);
  const minX=Math.min(...xs)-.0006,maxX=Math.max(...xs)+.0006,minY=Math.min(...ys)-.0005,maxY=Math.max(...ys)+.0005;
  const point=p=>[30+(p[0]-minX)/(maxX-minX)*540,180+(maxY-p[1])/(maxY-minY)*670];
  const line=(pts,color,width,fill=false)=>{
    if(!pts?.length)return;ctx.beginPath();pts.forEach((p,i)=>{const [x,y]=point(p);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';
    if(fill){ctx.closePath();ctx.fillStyle=color;ctx.fill();}else ctx.stroke();
  };
  ctx.fillStyle='#fff';ctx.fillRect(0,0,600,1050);ctx.fillStyle='#005e69';ctx.font='600 36px Montserrat, sans-serif';ctx.fillText('Campus Link',28,65);
  ctx.font='500 28px Montserrat, sans-serif';ctx.fillText(`${a} → ${b} · ${lang==='en'?'E-bike':'Xe đạp điện'}`,28,120);
  ctx.fillStyle='#e8eee8';ctx.fillRect(0,155,600,720);ctx.save();ctx.beginPath();ctx.rect(0,155,600,720);ctx.clip();
  for(const p of osmCorridor.parks||[])line(p.pts,'#d3e4ce',0,true);
  for(const p of osmCorridor.waters||[])line(p.pts,'#9bd1dc',0,true);
  for(const r of osmCorridor.roads||[]){line(r.pts,'#c8d3d0',r.tier<=2?11:7);line(r.pts,'#fff',r.tier<=2?7:4);}
  line(coords,'#fff',16);line(coords,'#c65b2a',9);
  for(const [p,name] of [[coords[0],parking[a].id],[coords.at(-1),parking[b].id]]){
    const [x,y]=point(p);ctx.fillStyle='#005e69';ctx.beginPath();ctx.arc(x,y,12,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#fff';ctx.fillRect(Math.max(5,Math.min(445,x-60)),y+20,145,40);ctx.fillStyle='#005e69';ctx.font='600 27px Montserrat, sans-serif';ctx.fillText(name,Math.max(10,Math.min(450,x-55)),y+50);
  }ctx.restore();
  ctx.fillStyle='#173d43';ctx.font='600 29px Montserrat, sans-serif';ctx.fillText(`${lang==='en'?'Return':'Trả xe'} · ${parking[b].id}`,28,925);
  ctx.font='400 23px Montserrat, sans-serif';ctx.fillText(lang==='en'?'Then walk to your classroom':'Sau đó đi bộ tới phòng học',28,965);
  ctx.font='400 16px sans-serif';ctx.fillText('© OpenStreetMap contributors · ODbL · Campus Link',28,1022);
  return canvas;
}
