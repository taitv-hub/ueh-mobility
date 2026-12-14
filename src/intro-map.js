// Plan view of the same local OSM extract and A → E sample as trip.html.
// Work in a local north-up metre frame; station labels denote stops, not gates.
import {osmCorridor} from './data/osm-corridor.js';
import {routes} from './route-library.js';

const metres = ([lon,lat])=>[(lon-106.6957)*109354, (10.7867-lat)*110574];
const trace = routes.AE.geometry.coordinates.map(metres);
const point = pair=>pair.map(n=>n.toFixed(2)).join(',');
const line = pts=>'M'+pts.map(point).join('L');
const radians=deg=>deg*Math.PI/180;

export function projectTrip(width,height) {
  const portrait=width/height<=1.05;
  const x=width*(portrait ? .49 : .68);
  const y=height*(portrait ? .435 : .5);
  const scale=Math.min(
    width*(portrait ? .72 : .46)/890,
    height*(portrait ? .48 : .70)/960
  );
  const project=([east,south])=>[x+east*scale,y+south*scale];
  return {width,portrait,project,scale,route:trace.map(project)};
}

function geography({project,scale,portrait,width}) {
  const path=pts=>line(pts.map(p=>project(metres(p))));
  const regions=(items,fill)=>`<path fill="${fill}" d="${items.map(({pts})=>path(pts)+'Z').join('')}"/>`;
  const blocks = [
    regions(osmCorridor.waters,'#acd9eb'),
    regions(osmCorridor.parks,'#b8dfc9'),
    regions([{pts:osmCorridor.campusA.buildingLonLat}],'#b3ccd0')
  ];
  // Batch by road type: street detail stays static while the vehicle moves.
  const roads=[4,3,2,1].map(tier=>({
    d:osmCorridor.roads.filter(r=>Math.min(r.tier,4)===tier).map(r=>path(r.pts)).join(''),
    width:Math.max(portrait?2.1:2.7, scale * ([0,17,13,9,6][tier]))
  }));
  for (const border of [true,false]) {
    for (const r of roads) blocks.push(`<path d="${r.d}" fill="none" stroke="${border?'#d9e0e0':'#fff'}" stroke-width="${r.width+(border?1.8:0)}" stroke-linejoin="round" stroke-linecap="round"/>`);
  }
  // Label anchors are local positions on the street vectors, separate from pins.
  const labels = [
    ['Hai Bà Trưng',48,263,41,false,.43],['Nguyễn Đình Chiểu',190,41,-46,false,.25],
    ['Võ Thị Sáu',-460,-70,-45],['Pasteur',-523,180,43],
    ['Đinh Tiên Hoàng',531,-99,43,false,.45],['Nguyễn Thị Minh Khai',383,292,-47,false,.26],
    ['Lê Văn Tám',-230,-190,0,true],['Hồ Con Rùa',98,502,0,true]
  ];
  for (const [title,east,south,angle,park,minScale=0] of labels) {
    const [x,y]=project([east,south]);
    // Keep names clear of stop tags and the moving map's cropped edges.
    const margin=width*.035+title.length*(portrait?2.7:3.2);
    if (scale<minScale || x<margin || x>width-margin || (scale<.28 && !park && Math.abs(east)>400)) continue;
    blocks.push(`<text transform="translate(${x} ${y}) rotate(${angle})"
      text-anchor="middle" dy=".31em" font-size="${portrait?10:12}" class="street-caption ${park?'is-landmark':''}">${title}</text>`);
  }
  return blocks.join('');
}

function station(pos,id,text) {
  const x=id==='A'?40:-42;
  const y=id==='A'?-24:28;
  return `<g transform="translate(${point(pos)})">
      <circle r="11" fill="#fff" stroke="#005e69" stroke-width="3"/>
      <circle r="5" fill="#005e69"/>
      <g transform="translate(${x} ${y})">
        <rect x="-37" y="-15" width="74" height="30" rx="15" fill="#003f48" stroke="#fff" stroke-width="2"/>
        <text text-anchor="middle" dy=".35em" fill="white" font-size="12" font-weight="600">${text} ${id}</text>
      </g>
    </g>`;
}

// Smooth heading through corners without cutting across blocks. Every sample
// comes from the same arc-length parameter as the route's animated dash.
function keyframes(path) {
  const len=path.getTotalLength();
  let last=0;
  return Array.from({length:151},(_,i)=>{
    const s=len*i/150;
    const p=path.getPointAtLength(s);
    const a=path.getPointAtLength(Math.max(0,s-6));
    const b=path.getPointAtLength(Math.min(len,s+6));
    let angle=Math.atan2(b.y-a.y,b.x-a.x)/radians(1);
    while (angle-last>180) angle-=360;
    while (angle-last<-180) angle+=360;
    last=angle;
    return {transform:`translate(${p.x}px,${p.y}px) rotate(${angle}deg)`};
  });
}

export function drawTrip(svg,stopText) {
  const {width,height}=svg.getBoundingClientRect();
  const frame=projectTrip(width,height);
  const path=line(frame.route);
  const first=frame.route[0],last=frame.route.at(-1);
  const thick=frame.portrait?6:8;
  svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
  svg.innerHTML=`
    <g>${geography(frame)}</g>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="${path}" stroke="#fff" stroke-width="${thick+5}"/>
      <path d="${path}" stroke="#9cbec0" stroke-width="${thick}" stroke-dasharray="2 9"/>
      <path d="${path}" stroke="#006570" stroke-width="${thick}" class="ride-line"/>
    </g>
    ${station(first,'A',stopText)}
    ${station(last,'E',stopText)}
    <circle cx="${last[0]}" cy="${last[1]}" r="11" class="arrival-ring" fill="none" stroke="#f36f32" stroke-width="3"/>
    <g class="shuttle-marker">
      <circle r="23" fill="#fff" opacity=".86"/>
      <g transform="scale(${frame.portrait ? .9 : 1})">
        <path d="M-11 -10h5M-11 10h5M7 -10h5M7 10h5" stroke="#123941" stroke-width="4" stroke-linecap="round"/>
        <rect x="-19" y="-10" width="38" height="20" rx="6" fill="#f67c3e" stroke="#7d391c" stroke-width="1.2"/>
        <path d="M9 -8Q15 -7 15 0T9 8Z" fill="#143944"/>
        <path d="M-14 -7v14M-9 -8h14M-9 8h14" stroke="#10414a" stroke-width="2.5" stroke-linecap="round"/>
        <rect x="-8" y="-5" width="12" height="10" rx="2" fill="#ffbf86"/>
        <path d="M17 -6v3M17 6v-3" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
      </g>
    </g>`;
  const ink=svg.querySelector('.ride-line');
  const length=ink.getTotalLength();
  ink.style.strokeDasharray=String(length);
  const arrival=svg.querySelector('.arrival-ring');
  arrival.style.transformOrigin=point(last).replace(',','px ')+'px';
  return {
    ink,length,arrival,endpoint:last,vehicle:svg.querySelector('.shuttle-marker'),travel:keyframes(ink)
  };
}
