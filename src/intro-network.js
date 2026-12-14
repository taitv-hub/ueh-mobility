// North-up, two-scale UEH campus atlas. All names follow the UEH directory.
// This is not the FLEX coverage network; only the A–E demo journey is drawn.
import {introAtlas} from './data/intro-atlas.js';
import {routes} from './route-library.js';

export const directorySource='https://hotro.ueh.edu.vn/bai-viet/dia-chi-cac-co-so-cua-ueh-12008';
// The 144 marker is a street-area reference (OSM way 606250251), not an address pin.
const citySites=[
  {id:'B',geo:[106.66725,10.76042],off:[-12,13],name:'279 Nguyễn Tri Phương'},
  {id:'C',geo:[106.67576,10.77309],off:[-14,-8],name:'91 đường 3/2'},
  {id:'H',geo:[106.67002,10.79604],off:[-15,-6],name:'1A Hoàng Diệu'},
  {id:'N',geo:[106.64054,10.70605],off:[16,5],name:'Nguyễn Văn Linh · UEH Green Living Hub'},
  {id:'KTX-NCT',geo:[106.67200,10.76032],off:[-14,32],name:'43–45 Nguyễn Chí Thanh',label:['KTX NCT','NCT dorm'],dorm:true},
  {id:'KTX-THD',geo:[106.69489,10.76706],off:[20,8],name:'135 Trần Hưng Đạo',label:['KTX THĐ','THĐ dorm'],dorm:true},
  {id:'144',geo:[106.62265,10.7226],off:[-12,-10],name:'Phạm Đức Sơn',label:['144*','144*'],area:true},
];
const centreSites=[
  {id:'A',geo:[106.69482,10.78302],off:[-31,5],name:'59C Nguyễn Đình Chiểu',topic:true},
  {id:'D',geo:[106.68726,10.79157],off:[-15,-9],name:'196 Trần Quang Khải'},
  {id:'E',geo:[106.69898,10.78970],off:[21,-13],name:'54 Nguyễn Văn Thủ',topic:true},
  {id:'I',geo:[106.69521,10.78309],off:[22,6],name:'17 Phạm Ngọc Thạch'},
  {id:'V',geo:[106.68233,10.78539],off:[-9,12],name:'232/6 Võ Thị Sáu'},
];

const merc=lat=>(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2;
function project(panel,[lon,lat]) {
  const [w,s,e,n]=panel.bounds,[width,height]=panel.size;
  return [(lon-w)*width/(e-w),(merc(lat)-merc(n))*height/(merc(s)-merc(n))];
}
const n=x=>Math.round(x*10)/10;
const xy=pts=>pts.map(n).join(' ');
const bg=p=>['green','water','canals','minor','major'].map(k=>p.paths[k]?'<path class="atlas-'+k+'" d="'+p.paths[k]+'"/>':'').join('');

function locator(site,p,en) {
  const [x,y]=project(p,site.geo),[dx,dy]=site.off,X=x+dx,Y=y+dy;
  const label=site.label?.[en?1:0]||site.id,w=Math.max(16,label.length*5.8+9),h=site.topic?20:16;
  const shape=site.area?'M-3 0 0-3 3 0 0 3Z':site.dorm?'M-3 0 0-3 3 0 0 3Z':'M-2.5-2.5H2.5V2.5H-2.5Z';
  return '<g class="atlas-site'+(site.topic?' is-topic':'')+(site.area?' is-area':'')+(site.dorm?' is-dorm':'')+'" data-site="'+site.id+'"><title>'+site.name+
    (site.area?(en?' (area)':' (khu vực)'):'')+'</title><path class="atlas-leader" d="M'+xy([x,y])+'L'+xy([X,Y])+'"/>'+
    '<path class="atlas-point" d="'+shape+'" transform="translate('+xy([x,y])+')"/><g transform="translate('+xy([dx<0?X-w:X,Y])+')">'+
    '<rect class="atlas-tag" y="'+(-h/2)+'" width="'+n(w)+'" height="'+h+'" rx="2"/><text class="atlas-label" x="'+n(w/2)+'" dy=".36em" text-anchor="middle">'+label+'</text></g></g>';
}
function scale(p,km) {
  const [west,south,east,north]=p.bounds,[w,h]=p.size;
  const l=km*1000*w/((east-west)*111319*Math.cos((south+north)*Math.PI/360));
  return '<g class="atlas-scale" transform="translate(14 '+(h-11)+')"><path d="M0-4V0H'+n(l)+'V-4"/><text x="'+n(l/2)+'" y="-6" text-anchor="middle">'+(km===2?'2 km':'500 m')+'</text></g>';
}
function panelTitle(number,city) {
  return '<g class="atlas-panel-title"><rect width="114" height="24"/><text x="9" y="15"><tspan>'+number+'</tspan><tspan dx="7">'+city+'</tspan></text></g>';
}
function cityPanel(en) {
  const p=introAtlas.city,[w,h]=p.size,[west,south,east,north]=introAtlas.central.bounds;
  const [x,y]=project(p,[west,north]),[a,b]=project(p,[east,south]);
  return '<svg class="atlas-city" viewBox="0 0 '+w+' '+h+'" aria-hidden="true">'+bg(p)+
    '<text class="atlas-water-label" x="304" y="105" transform="rotate(-50 304 105)">'+(en?'Saigon River':'Sông Sài Gòn')+'</text>'+
    '<rect class="atlas-inset-guide" x="'+n(x)+'" y="'+n(y)+'" width="'+n(a-x)+'" height="'+n(b-y)+'"/>'+
    '<path class="atlas-leader" d="M'+xy([a,b])+'h8l12 10h12"/><text class="atlas-inset-text" x="'+n(a+35)+'" y="'+n(b+13)+'">02</text>'+
    citySites.map(s=>locator(s,p,en)).join('')+panelTitle('01',en?'Ho Chi Minh City':'TP. Hồ Chí Minh')+scale(p,2)+
    '<g class="atlas-compass" transform="translate(359 16)"><text text-anchor="middle" y="0">N</text><path d="M0 5-4 16 0 13 4 16Z"/></g></svg>';
}
function centrePanel(en) {
  const p=introAtlas.central,[w,h]=p.size;
  const d='M'+routes.AE.geometry.coordinates.map(point=>xy(project(p,point))).join('L');
  return '<svg class="atlas-centre" viewBox="0 0 '+w+' '+h+'" aria-hidden="true"><defs><clipPath id="atlas-centre-clip">'+
    '<rect width="'+w+'" height="'+h+'"/></clipPath></defs>'+bg(p)+'<g clip-path="url(#atlas-centre-clip)">'+
    '<path class="atlas-route-back" d="'+d+'"/><path class="atlas-route" data-network-route="A-E" d="'+d+'"/></g>'+
    centreSites.map(s=>locator(s,p,en)).join('')+panelTitle('02',en?'City centre':'Khu vực trung tâm')+scale(p,.5)+
    '<g class="atlas-route-key" transform="translate(279 '+(h-13)+')"><path d="M0-2h13"/><text x="18" y="1">'+(en?'A ↔ E route':'Tuyến A ↔ E')+'</text></g></svg>';
}
export function renderNetworkBeat(en=false) {
  const title=en?'UEH campus network':'Hệ thống cơ sở UEH';
  const mapDesc=en?'Overview map of Ho Chi Minh City with a central map and the A to E route.':'Bản đồ TP. Hồ Chí Minh, phóng to khu vực trung tâm và tuyến A đến E.';
  return [
    '<section class="ride-network ride-network-editorial" aria-hidden="true">',
    '<div class="network-heading"><p class="network-kicker">UEH <i></i>',en?'LOCATION ATLAS':'BẢN ĐỒ VỊ TRÍ','</p><h2>',title,'</h2></div>',
    '<figure class="ride-atlas network-plates" role="img" aria-label="',mapDesc,'">',cityPanel(en),centrePanel(en),'</figure>',
    '<div class="ride-directory network-index" data-directory="',directorySource,'">',
    '<div class="network-city-index"><h3>',en?'Ho Chi Minh City':'TP. Hồ Chí Minh','</h3>',
    '<p>',en?'Campuses':'Cơ sở',' <b>A · B · C · D · E · H · I · N · V</b></p>',
    '<p><b>144 Phạm Đức Sơn</b> <span class=network-area-note>',en?'(street area)':'(khu vực)','</span></p><p>',en?'Dormitories':'Ký túc xá',' <b>Trần Hưng Đạo · Nguyễn Chí Thanh</b></p></div>',
    '<div class="network-regions"><div><small>VĨNH LONG</small><strong>UEH Mekong</strong><p>',en?'Sites 1 &amp; 2':'Cơ sở 1 và 2',
    '</p></div><div><small>KHÁNH HÒA</small><strong>UEH Nexus Nha Trang</strong></div></div></div>',
    '<small class="network-attribution">© OpenStreetMap contributors · ODbL · OpenMapTiles / OpenFreeMap</small></section>',
  ].join('');
}
