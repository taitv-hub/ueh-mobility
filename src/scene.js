// Perspective scene drawn with Three.js camera projection. Canvas also works without WebGL.


const roomDoors = {E302:[4.2,2.62], E501:[8.18,4.6]};
const roomBounds = [[.35,2.62,2.55,6.95],[2.72,2.62,5.38,6.95],[6.45,.25,9.85,2.18],[8.18,2.62,9.85,6.95]];
const v = (x,y,z) => new THREE.Vector3(x,y,z);

export function indoorWorld(room, mode) {
  const height=room.floor*1.8, [x,z]=roomDoors[room.id];
  const start=room.id==='E302'?[[x,z],[x,2.38],[5.72,2.38],[5.72,4.55]]:[[x,z],[7.82,z],[7.82,4.55]];
  const points=[...start,[6.55,4.55],[6.55,3.6]].map(([a,b])=>v(a,height,b));
  const thresholds=[points.length-1];
  for(let f=room.floor;f>0;f--) {
    points.push(v(6.05,(f-.5)*1.8,3),v(6.55,(f-1)*1.8,3.6));
  }
  thresholds.push(points.length-1);
  points.push(v(6.55,0,4.55),v(7.82,0,4.55),v(7.82,0,7.2),v(14.1,0,7.2));
  thresholds.push(points.length-1);
  points.push(v(14.1,0,10.3),v(19,0,10.3));
  const boxes=[];
  const box=(...args)=>boxes.push(args);
  const slabs=[0,room.floor];
  for(const f of slabs){
    const y=f*1.8;
    box(5,y-.12,3.65,10.2,.17,7.5,'#c2d7ce');
    if(f)roomBounds.forEach(([x1,z1,x2,z2],i)=>box((x1+x2)/2,y,(z1+z2)/2,x2-x1,.38,z2-z1,(room.id==='E302'?i===1:i===3)?'#d19469':'#9eb5af'));
  }
  for(let f=0;f<=room.floor;f++)box(6.55,f*1.8-.09,3.6,1.45,.15,1.55,'#73958e');
  box(14.1,0,6.65,.18,1.25,.18,'#3d6657');box(14.1,0,7.75,.18,1.25,.18,'#3d6657');box(14.1,1.25,7.2,.2,.18,1.32,'#3d6657');
  box(19,0,10.8,.13,1.05,.13,'#304f45');box(19,1,10.8,1.25,.65,.14,'#df986e');
  const labels=[room.id,'CT1 ↓','Tầng trệt','Cổng Nguyễn Văn Thủ',mode==='flex'?'Trạm E':'Xe XM-01'];
  return {points,boxes,labels,indices:[0,...thresholds,points.length-1],kind:'walk'};
}

export function roadWorld(mode,sample,first,last) {
  const coords=sample.geometry.coordinates,[lon,lat]=coords[0];
  const points=coords.map(([x,y])=>v((x-lon)*109300,0,(lat-y)*111200));
  return {points,boxes:[],labels:[first,last],indices:[0,points.length-1],kind:mode,coords};
}

export function playScene(host,world,onFinish,onPosition) {
  const canvas=host.querySelector('canvas'),ctx=canvas.getContext('2d');
  const button=host.querySelector('[data-play]'),seek=host.querySelector('[data-seek]'),caption=host.querySelector('output');
  const {points,boxes,indices,labels,kind}=world,walking=kind==='walk';
  const distances=[0];
  points.slice(1).forEach((p,i)=>distances.push(distances[i]+p.distanceTo(points[i])));
  const total=distances.at(-1),duration=walking?16500:19000;
  let progress=0,running=false,last=0,frame=0,finished=false;
  const camera=new THREE.PerspectiveCamera(42,1,.01,5000);
  function draw(){
    const width=canvas.clientWidth||360,height=canvas.clientHeight||280;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr)}
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const distance=total*progress;
    let i=1;while(i<points.length-1&&distances[i]<distance)i++;
    const portion=(distance-distances[i-1])/(distances[i]-distances[i-1]||1);
    const pos=points[i-1].clone().lerp(points[i],portion);
    const direction=points[i].clone().sub(points[i-1]);
    camera.aspect=width/height;
    const zoom=walking?Math.max(1,1.55/camera.aspect):1;
    camera.position.copy(pos).add(walking?v(6,8,10).multiplyScalar(zoom):v(48,95,110));
    camera.lookAt(pos);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    const project=p=>{const q=p.clone().project(camera);return [(q.x+1)*width/2,(1-q.y)*height/2,q.z]};
    ctx.fillStyle='#f1f5ed';ctx.fillRect(0,0,width,height);
    function stroke(path,color,weight){
      ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.lineCap='round';ctx.lineJoin='round';
      for(let j=1;j<path.length;j++){const a=project(path[j-1]),b=project(path[j]);if(a[2]>=1||b[2]>=1||a[2]<-1||b[2]<-1)continue;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()}
    }
    function cuboid([x,y,z,w,h,d,color],angle=0){
      const corners=[];
      for(const dy of [0,h])for(const dz of [-d/2,d/2])for(const dx of [-w/2,w/2])corners.push(v(x+dx*Math.cos(angle)+dz*Math.sin(angle),y+dy,z-dx*Math.sin(angle)+dz*Math.cos(angle)));
      const faces=[[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5],[4,5,7,6]].map((ids,n)=>({q:ids.map(k=>project(corners[k])),shade:[.73,.83,.67,.79,1][n]}));
      faces.sort((a,b)=>b.q.reduce((s,p)=>s+p[2],0)-a.q.reduce((s,p)=>s+p[2],0));
      for(const {q,shade} of faces){if(q.some(p=>p[2]>1||p[2]<-1))continue;ctx.fillStyle=new THREE.Color(color).multiplyScalar(shade).getStyle();ctx.beginPath();q.forEach(([a,b],k)=>k?ctx.lineTo(a,b):ctx.moveTo(a,b));ctx.closePath();ctx.fill()}
    }
    const visible=boxes.filter(b=>b[1]<=pos.y+.45).sort((a,b)=>b[1]-a[1]);
    visible.sort((a,b)=>camera.position.distanceToSquared(v(b[0],b[1],b[2]))-camera.position.distanceToSquared(v(a[0],a[1],a[2])));
    visible.forEach(b=>cuboid(b));
    if(!walking)stroke(points,'#b4c5bd',18);
    stroke(points,'#4f9880',walking?3:5);
    const [x,y,z]=pos.toArray(),angle=Math.atan2(direction.x,direction.z);
    if(walking){
      const swing=Math.sin(distance*13)*.12;
      for(const side of [-1,1]){
        const dx=side*.1, dz=side*swing;
        cuboid([x+dx*Math.cos(angle)+dz*Math.sin(angle),y,z-dx*Math.sin(angle)+dz*Math.cos(angle),.13,.32,.16,'#263d46'],angle);
      }
      cuboid([x,y+.3,z,.37,.42,.24,'#087964'],angle);
      cuboid([x,y+.73,z,.25,.25,.24,'#ca9263'],angle);
    }
    else{
      const bus=kind==='flex',length=bus?11:5;
      const part=(offset,base,w,h,d,c)=>cuboid([x+offset*Math.sin(angle),base,z+offset*Math.cos(angle),w,h,d,c],angle);
      if(bus){part(0,.3,4,3.5,length,'#087462');part(0,2,4.1,1.6,9,'#98c5ce');part(0,3.62,4.15,.48,11,'#f1d090')}
      else{part(-1.7,0,.8,1.35,1.45,'#283c39');part(1.7,0,.8,1.35,1.45,'#283c39');part(0,1,1.45,1.15,length,'#ee7549');part(-.6,2,1.2,.5,2,'#273e3b');part(1.6,2,.45,1.1,.45,'#325449');part(1.6,3,2,.28,.35,'#325449')}
      const a=world.coords[i-1],b=world.coords[i];onPosition?.([a[1]+(b[1]-a[1])*portion,a[0]+(b[0]-a[0])*portion]);
    }
    let current=0;for(let k=1;k<indices.length;k++)if(distance+.001>=distances[indices[k]])current=k;
    const next=Math.min(current+1,labels.length-1);
    caption.textContent=current===next?labels[current]:labels[current]+' → '+labels[next];
    const [px,py]=project(pos);ctx.font='bold 14px system-ui';const tag=walking?labels[current]:(kind==='flex'?'Buýt FLEX':'Xe máy điện');const tagWidth=ctx.measureText(tag).width+16;
    ctx.fillStyle='#163c34';ctx.fillRect(px-tagWidth/2,py-49,tagWidth,22);ctx.fillStyle='white';ctx.textAlign='center';ctx.fillText(tag,px,py-33);ctx.textAlign='left';
    seek.value=Math.round(progress*1000);
  }
  function complete(){if(finished)return;finished=true;running=false;onFinish()}
  function tick(now){if(!host.isConnected)return;if(running){progress=Math.min(1,progress+(last?Math.min(now-last,100):0)/duration);last=now;draw();if(progress>=1){complete();return}frame=requestAnimationFrame(tick)}}
  button.onclick=()=>{running=!running;last=0;button.textContent=running?'Tạm dừng':'Tiếp tục';cancelAnimationFrame(frame);if(running)frame=requestAnimationFrame(tick)};
  seek.oninput=()=>{progress=Number(seek.value)/1000;draw()};
  seek.onchange=()=>{if(progress>=1)complete()};
  const observer=new ResizeObserver(draw);observer.observe(canvas);draw();
  return ()=>{running=false;cancelAnimationFrame(frame);observer.disconnect()};
}