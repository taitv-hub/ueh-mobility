// All camera coordinates and both layers are baked from the existing scene.
// See tools/render-intro-models.cjs. Only these small stills travel to the phone.
import {campusViews} from './intro-views.js';

export function drawSection(svg,campus) {
  const {width,height,path,center,polygon,id}=campusViews[campus];
  const image=kind=>new URL('../assets/intro/'+campus+'-'+kind+'.webp',import.meta.url).href;
  const [x,y]=center;
  const [gateX,gateY]=campus==='A'?path.at(-1):path[0];
  const track='M'+path.map(p=>p.join(' ')).join('L');
  const stem=campus==='A'?y-85:y-220;
  const labelScale=campus==='A'?1:1.13;
  svg.setAttribute('viewBox',[0,0,width,height].join(' '));
  svg.innerHTML=`
    <image width="${width}" height="${height}" href="${image('section')}"/>
    <polygon points="${polygon.map(p=>p.join(',')).join(' ')}" fill="#ff872f" fill-opacity=".67" stroke="#b94d14" stroke-width="3"/>
    <g stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="${track}" stroke="#fff" stroke-width="21"/>
      <path d="${track}" stroke="#719da4" stroke-width="10" stroke-dasharray="4 15"/>
      <path d="${track}" stroke="#e75517" stroke-width="12" class="hall-ink"/>
    </g>
    <circle cx="${gateX}" cy="${gateY}" r="16" fill="#00646d" stroke="#fff" stroke-width="6"/>
    <image width="${width}" height="${height}" href="${image('full')}" class="hall-shell"/>
    <path d="M${x} ${y}V${y-stem}" stroke="#fff" stroke-width="9"/>
    <path d="M${x} ${y}V${y-stem}" stroke="#005e69" stroke-width="4"/>
    <circle cx="${x}" cy="${y}" r="12" fill="#005e69" stroke="white" stroke-width="5"/>
    <g transform="translate(${x} ${y-stem}) scale(${labelScale})">
      <rect x="-97" y="-40" width="194" height="80" rx="40" fill="#004851" stroke="white" stroke-width="5"/>
      <text y="16" fill="white" text-anchor="middle" font-size="46" font-weight="600">${id}</text>
    </g>
    <g class="hall-marker">
      <circle r="29" fill="#ff7b3d" opacity=".27"/>
      <circle r="20" fill="#e85c22" stroke="white" stroke-width="6"/>
    </g>`;
  const ink=svg.querySelector('.hall-ink');
  const length=ink.getTotalLength();
  ink.style.strokeDasharray=String(length);
  const travel=Array.from({length:121},(_,i)=>{
    const p=ink.getPointAtLength(length*i/120);
    return {transform:`translate(${p.x}px,${p.y}px)`};
  });
  return {ink,length,travel,vehicle:svg.querySelector('.hall-marker'),shell:svg.querySelector('.hall-shell')};
}
