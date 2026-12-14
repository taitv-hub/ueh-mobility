// The site data contains OSM roads and open building footprints, not Google Maps
// or Street View imagery. Materials, missing heights and planting are illustrative.
let dataPromise;
const wallColors=[0xdbcbbb,0xe3dcd0,0xd3c6b5,0xc2c9c9,0xcbb2a2,0xe9dfcc];
const roofColors=[0x878784,0x9c8879,0x9b6d55,0x87959c,0xacaaa0];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const avg=(poly)=>poly.reduce((c,p)=>[c[0]+p[0]/poly.length,c[1]+p[1]/poly.length],[0,0]);

function polyDist(p,a,b) {
  const x=b[0]-a[0], z=b[1]-a[1], l=x*x+z*z;
  const t=l?clamp(((p[0]-a[0])*x+(p[1]-a[1])*z)/l,0,1):0;
  return Math.hypot(p[0]-a[0]-x*t,p[1]-a[1]-z*t);
}
function distanceFromRoad(p,roads) {
  let best=Infinity;
  for(const r of roads) for(let i=1;i<r.points.length;i++) {
    best=Math.min(best,polyDist(p,r.points[i-1],r.points[i])-r.width/2);
  }
  return best;
}
function inside(pt,ring) {
  let v=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const a=ring[i],b=ring[j];
    if((pt[1]<a[1])!==(pt[1]<b[1]) && pt[0]<(b[0]-a[0])*(pt[1]-a[1])/(b[1]-a[1])+a[0])v=!v;
  }
  return v;
}

function strip(THREE,points,width,y) {
  const p=[], ix=[];
  const off=width/2;
  for(let i=0;i<points.length;i++) {
    const [x,z]=points[i];
    const left=points[Math.max(0,i-1)],right=points[Math.min(points.length-1,i+1)];
    const dx=right[0]-left[0],dz=right[1]-left[1],l=Math.hypot(dx,dz)||1;
    p.push(x-dz/l*off,y,z+dx/l*off,x+dz/l*off,y,z-dx/l*off);
    if(i) {const a=(i-1)*2;ix.push(a,a+1,a+2,a+1,a+3,a+2);}
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setIndex(ix);g.computeVertexNormals();
  return g;
}
function samplePath(points,spacing,offset=0) {
  const out=[];
  let dist=0,next=spacing*.55;
  for(let i=1;i<points.length;i++) {
    const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    if(len<.01)continue;
    while(next<=dist+len){
      const f=(next-dist)/len;
      out.push({x:a[0]+dx*f-dz/len*offset,z:a[1]+dz*f+dx/len*offset,angle:Math.atan2(-dz,dx)});
      next+=spacing;
    }
    dist+=len;
  }
  return out;
}
function sidewalk(road) {
  return road.width>=6.5 ? 2.45 : road.width>=4.5 ? 1.45 : .6;
}
function addInstances(THREE,group,geo,mat,rows) {
  if (!rows.length) return;
  const mesh=new THREE.InstancedMesh(geo,mat,rows.length);
  const pose=new THREE.Object3D();
  rows.forEach((r,i)=>{
    pose.position.set(r.x,r.y,r.z);pose.scale.set(r.w,r.h,r.d);
    pose.rotation.y=r.angle||0;pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;group.add(mesh);
}

export function loadCampusENeighborhood() {
  if(!dataPromise){
    const read=async path=>{const response=await fetch(path);if(!response.ok)throw Error('Missing E context');return response.json();};
    dataPromise=Promise.all([
      read('./assets/models/campus-e-neighborhood.json'),
      read('./assets/models/campus-a-tree-template.json')
    ]).catch(e=>{dataPromise=null;throw e;});
  }
  return dataPromise;
}

export function createCampusENeighborhood(THREE, data, tree, trackGeo, trackMat) {
  const group=new THREE.Group();
  group.name='Campus E · streets and open footprints';
  const palette=colors=>colors.map(color=>trackMat(new THREE.MeshStandardMaterial({color,roughness:.91})));
  const walls=palette(wallColors),roofs=palette(roofColors);
  const paving=trackMat(new THREE.MeshStandardMaterial({color:0xaca99e,roughness:.94,side:THREE.DoubleSide}));
  const curb=trackMat(new THREE.MeshStandardMaterial({color:0xcbc0b1,roughness:.93,side:THREE.DoubleSide}));
  const road=trackMat(new THREE.MeshStandardMaterial({color:0x495459,roughness:.97,side:THREE.DoubleSide}));
  const alley=trackMat(new THREE.MeshStandardMaterial({color:0x86847a,roughness:.97,side:THREE.DoubleSide}));
  const base=trackMat(new THREE.MeshStandardMaterial({color:0xaaa99c,roughness:1}));
  const plotMat=trackMat(new THREE.MeshStandardMaterial({color:0xb9b4a6,roughness:.91}));
  const mesh=new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(290,270)),base);
  mesh.rotation.x=-Math.PI/2;mesh.position.set(24,-.19,10);group.add(mesh);
  const box=trackGeo(new THREE.BoxGeometry(1,1,1));
  const trimRows=[], windows=[], marks=[];
  for(const r of [...data.roads].sort((a,b)=>a.width-b.width)){
    if(r.points.length<2)continue;
    const sw=sidewalk(r);
    group.add(new THREE.Mesh(trackGeo(strip(THREE,r.points,r.width+sw*2,-.07)),paving));
    group.add(new THREE.Mesh(trackGeo(strip(THREE,r.points,r.width+.48,-.053)),curb));
    group.add(new THREE.Mesh(trackGeo(strip(THREE,r.points,r.width,-.041+r.width*.0008)),r.width>=5.5?road:alley));
    if (r.width>=7) for(const d of samplePath(r.points,6.4)) {
      marks.push({x:d.x,z:d.z,y:-.021,w:1.85,d:.095,h:.006,angle:d.angle});
    }
  }
  addInstances(THREE,group,box,trackMat(new THREE.MeshStandardMaterial({color:0xc3c0a8,roughness:1})),marks);
  const roofsSmall=[];
  data.buildings.forEach((b,i)=>{
    const outline=b.outline;
    if(outline.length<3)return;
    const [x,z]=avg(outline), local=Math.hypot(x-8,z);
    const hash=(Math.abs(Math.round(x*11+z*17)) ^ (i*173))>>>0;
    const designHeight=6.5+(hash%5)*2.2;
    const h=Number.isFinite(b.height) ? clamp(b.height,3.6,38) : designHeight;
    const shape=new THREE.Shape();shape.moveTo(outline[0][0],-outline[0][1]);
    for(const [px,pz] of outline.slice(1))shape.lineTo(px,-pz);
    shape.closePath();
    const shell=trackGeo(new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,curveSegments:1}));
    shell.rotateX(-Math.PI/2);
    const obj=new THREE.Mesh(shell,[roofs[hash%roofs.length],walls[(hash>>>3)%walls.length]]);
    obj.position.y=-.13;group.add(obj);
    if(local>82||outline.length>19)return;
    const plot=trackGeo(new THREE.ShapeGeometry(shape));
    plot.translate(-x,z,0);plot.scale(1.17,1.17,1);plot.translate(x,-z,0);plot.rotateX(-Math.PI/2);
    const setback=new THREE.Mesh(plot,plotMat);
    setback.position.y=-.115;
    group.add(setback);
    // Dress the road-facing edge only, rather than putting windows on every
    // shared wall of the dense neighborhood.
    let best=null, score=-Infinity;
    for(let n=0;n<outline.length;n++){
      const a=outline[n],c=outline[(n+1)%outline.length],dx=c[0]-a[0],dz=c[1]-a[1],l=Math.hypot(dx,dz);
      if(l<3.8)continue;
      const mx=(a[0]+c[0])/2,mz=(a[1]+c[1])/2;
      const value=l*.32-distanceFromRoad([mx,mz],data.roads);
      if(value>score){best={a,dx,dz,l,mx,mz};score=value;}
    }
    if(!best)return;
    const {a,dx,dz,l,mx,mz}=best, angle=Math.atan2(-dz,dx);
    let nx=-dz/l,nz=dx/l;
    if((mx-x)*nx+(mz-z)*nz<0){nx=-nx;nz=-nz;}
    const count=clamp(Math.floor((l-.45)/2.2),1,6), floorCount=clamp(Math.floor(h/3.05),1,6), pitch=l/(count+1);
    const paneWidth=clamp(pitch*.53,0.66,1.43);
    for(let f=0;f<floorCount;f++){
      const y=(f+.56)*h/floorCount;
      for(let c=1;c<=count;c++){
        const fx=a[0]+dx*c/(count+1)+nx*.042,fz=a[1]+dz*c/(count+1)+nz*.042;
        windows.push({x:fx,z:fz,y,w:paneWidth,h:f===0?1.37:1.07,d:.056,angle});
      }
    }
    trimRows.push({x:mx+nx*.067,z:mz+nz*.067,y:h-.37,w:l*.97,h:.19,d:.12,angle});
    if((hash%4)===0&&inside([x,z],outline)) {
      roofsSmall.push({x,z,y:h+.23,w:1.1,h:.54,d:.78,angle});
    }
  });
  addInstances(THREE,group,box,trackMat(new THREE.MeshStandardMaterial({color:0x61838e,roughness:.51})),windows);
  addInstances(THREE,group,box,trackMat(new THREE.MeshStandardMaterial({color:0xece1d2,roughness:.85})),trimRows);
  addInstances(THREE,group,box,trackMat(new THREE.MeshStandardMaterial({color:0xb8b6a6,roughness:.87})),roofsSmall);
  const planted=[];
  for(const r of data.roads.filter(r=>r.width>=6.8)){
    for(const side of [-1,1]) for(const d of samplePath(r.points,10.5,side*(r.width/2+sidewalk(r)*.61))){
      if(Math.hypot(d.x-14,d.z-9)>92 || distanceFromRoad([d.x,d.z],data.roads)<.7)continue;
      // Preserve the whole Campus E forecourt and clear walking space at the gate.
      if(d.x>12&&d.x<29.7&&d.z>-13&&d.z<18.5)continue;
      if(data.buildings.some(b=>inside([d.x,d.z],b.outline)))continue;
      if(planted.some(p=>Math.hypot(p.x-d.x,p.z-d.z)<5.8))continue;
      planted.push(d);
    }
  }
  function templateGeometry(m){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(m.position,3));g.setIndex(m.index);
    g.computeVertexNormals();return trackGeo(g);
  }
  const canopy=templateGeometry(tree.canopy),trunk=templateGeometry(tree.trunk);
  const treeMat=name=>trackMat(new THREE.MeshStandardMaterial({
    color:new THREE.Color().setRGB(...tree.palette[name]),roughness:.87
  }));
  const trunks=[], shades=[[],[],[]];
  const treeBeds=[];
  planted.slice(0,38).forEach((p,i)=>{
    const width=3.7+(i%5)*.65, clear=2.35+(i%4)*.41;
    trunks.push({x:p.x,z:p.z,y:-.06,w:.22+(i%4)*.035,h:clear+1.18,d:.23+(i%4)*.032,angle:i*.33});
    shades[(i*11+3)%3].push({x:p.x,z:p.z,y:clear,w:width,h:width*.87,d:width*.98,angle:i*.83});
    treeBeds.push({x:p.x,z:p.z,y:-.053,w:1.78,h:.065,d:1.04,angle:p.angle});
  });
  addInstances(THREE,group,box,trackMat(new THREE.MeshStandardMaterial({color:0x627356,roughness:1})),treeBeds);
  addInstances(THREE,group,trunk,treeMat('Tree trunk'),trunks);
  ['Canopy olive','Canopy green','Canopy light'].forEach((name,i)=>addInstances(THREE,group,canopy,treeMat(name),shades[i]));
  group.userData.neighborhood={roads:data.roads.length,buildings:data.buildings.length,trees:trunks.length};
  return group;
}
