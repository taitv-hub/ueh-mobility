// Regenerate only when a model, room graph or camera changes.
// Run alongside "node server.js"; requires Playwright plus a WebGL-capable Chromium.
// CHROMIUM_PATH=/path/to/chromium node tools/render-intro-models.cjs
// No render-time THREE/GLB dependency is added to the live intro.
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
const origin=process.env.MOBILITY_ORIGIN || 'http://127.0.0.1:4173';
const output=path.join(root,'assets','intro');
async function render(campus) {
  const {loadCampusAArchitecture,loadCampusELiteFloors,campusAToThreeVec}=await import('/src/scene-webgl.js');
  const {campusELocalToViewerNorm,planCampusRoute,CAMPUS_E_TOUR_SCALE}=await import('/src/campus-nav.js');
  const {campusEStoreyPlacement,buildCampusEJointBacking,CAMPUS_E_STOREY_HEIGHT:rise}=await import('/src/campus-e-stack.js');
  const isA=campus==='A';
  const nav=planCampusRoute(isA ? {roomId:'A.201',direction:'from_room'} : {roomId:'E302',direction:'to_room'});
  const {room}=nav;
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
  renderer.outputEncoding=THREE.sRGBEncoding;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled=true;
  renderer.setClearColor(0,0);
  const scene=new THREE.Scene();
  const architecture=new THREE.Group();
  scene.add(architecture);
  const clip=new THREE.Plane(new THREE.Vector3(0,-1,0),500);
  const levels=[];
  function add(parent,geo,color,level,part) {
    const mat=new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide,
      roughness:.89,metalness:0,flatShading:true,clippingPlanes:[clip],clipShadows:true,
      polygonOffset:part==='floor',polygonOffsetFactor:1,polygonOffsetUnits:1});
    const mesh=new THREE.Mesh(geo,mat);
    mesh.castShadow=true;mesh.receiveShadow=true;
    parent.add(mesh);
    levels.push({mesh,level});
  }
  let projectModel,roomAt;
  if(isA) {
    // Same 1:1 JSON room/facade triangulation and origin as the live model.
    for(const [key,items] of await loadCampusAArchitecture()) {
      const level=key.startsWith('floor-')?Number(key.slice(6)):-1;
      for(const {geo,rgb} of items) {
        const tint=new THREE.Color(...rgb.map(v=>v/255)).convertSRGBToLinear();
        if(rgb[0]>190 && rgb[2]>155) tint.lerp(new THREE.Color(0xe3eee9).convertSRGBToLinear(),.43);
        if(rgb[0]<65 && rgb[2]>65) tint.lerp(new THREE.Color(0x105562).convertSRGBToLinear(),.46);
        add(architecture,geo,tint,level);
      }
    }
    projectModel=p=>campusAToThreeVec(p).add(new THREE.Vector3(0,.15,0));
    roomAt=(u,v)=>projectModel([u,v,room.elevation]);
  } else {
    // No yaw correction: in the actual app +X is the courtyard facing Nguyễn Văn Thủ.
    const {floorDefs,horizontalCenter:center}=await loadCampusELiteFloors();
    for(const {floor,bounds,surfaces} of floorDefs) {
      const group=new THREE.Group();
      const placement=campusEStoreyPlacement(floor,bounds.min.y,bounds.max.y);
      group.position.set(-center[0],placement.y,-center[1]);
      group.scale.y=placement.scaleY;
      architecture.add(group);
      for(const {kind,geometry} of surfaces) {
        const color=({floor:0xe1e5dd,slab:0xadc4c3,wall:0x6e9b9f})[kind] || 0x77a4a9;
        add(group,geometry,new THREE.Color(color).convertSRGBToLinear(),floor,kind);
      }
    }
    const backing=buildCampusEJointBacking(THREE,center,clip,x=>x,m=>{
      m.color.convertSRGBToLinear();m.clipShadows=true;return m;
    });
    architecture.add(backing);
    projectModel=([x,y,z])=>{
      if(x>14.5) return projectModel([14.1,0,7.2]).add(new THREE.Vector3((x-14.1)*CAMPUS_E_TOUR_SCALE,0,(z-7.2)*CAMPUS_E_TOUR_SCALE));
      const f=y/2.4;
      const i=Math.min(7,Math.max(0,Math.round(f)));
      const {bounds}=floorDefs[i];
      const n=campusELocalToViewerNorm([x,z],i);
      return new THREE.Vector3(THREE.MathUtils.lerp(bounds.min.x,bounds.max.x,n.x/100)-center[0],
        f*rise+.35,THREE.MathUtils.lerp(bounds.max.z,bounds.min.z,n.y/100)-center[1]);
    };
    roomAt=(x,z)=>projectModel([x,room.floor*2.4,z]);
  }
  const path3D=nav.waypoints3D.map(projectModel);
  const [x1,y1,x2,y2]=room.box;
  const polygon=[roomAt(x1,y1),roomAt(x2,y1),roomAt(x2,y2),roomAt(x1,y2)];
  const center=roomAt((x1+x2)/2,(y1+y2)/2);
  // Orthographic camera and exactly the same world transform for the vector overlay.
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,550);
  const heading=isA?[-.5,.94,1]:[1,1.12,.94];
  camera.position.fromArray(heading).normalize().multiplyScalar(240);
  camera.lookAt(0,0,0);
  camera.updateMatrixWorld();
  architecture.updateMatrixWorld(true);
  const footprint=new THREE.Box3(),v=new THREE.Vector3();
  function include(p){ footprint.expandByPoint(p.applyMatrix4(camera.matrixWorldInverse)); }
  architecture.traverse(mesh=>{
    if(!mesh.isMesh) return;
    const p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i++) include(v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld));
  });
  path3D.forEach(p=>include(p.clone()));
  const {min,max}=footprint;
  const span=max.x-min.x,margin=span*.04;
  camera.left=min.x-margin;camera.right=max.x+margin;
  camera.top=max.y+margin;camera.bottom=min.y-margin;
  camera.updateProjectionMatrix();
  const width=1152,height=Math.round(width*(camera.top-camera.bottom)/(camera.right-camera.left));
  renderer.setSize(width,height);
  const xy=p=>{const q=p.clone().project(camera);return [Math.round((q.x+1)*width*.5),Math.round((1-q.y)*height*.5)]};
  const data={id:room.id,width,height,center:xy(center),polygon:polygon.map(xy),path:path3D.map(xy)};
  const sky=new THREE.HemisphereLight(0xf0faff,0x91aba7,.56);
  scene.add(sky);
  const sun=new THREE.DirectionalLight(0xfff4e3,.65);
  sun.position.set(-36,68,24);
  sun.castShadow=true;
  const range=isA?55:38;
  Object.assign(sun.shadow.camera,{left:-range,right:range,top:range,bottom:-range,near:.1,far:175});
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.bias=-.00012;sun.shadow.normalBias=.018;
  scene.add(sun);
  const fill=new THREE.DirectionalLight(0xc0e0ff,.22);
  fill.position.set(2,1,-2);
  scene.add(fill);
  function still() {
    renderer.render(scene,camera);
    const result=renderer.domElement.toDataURL('image/webp',.92);
    if(!result.startsWith('data:image/webp;')) throw Error('WebP export failed');
    return result.split(',')[1];
  }
  const full=still();
  for(const {mesh,level} of levels) mesh.visible=level<=room.floor;
  clip.constant=isA?room.elevation+1.5:room.floor*rise+1.48;
  const section=still();
  renderer.dispose();
  return {data,full,section};
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage();
    page.on('pageerror',e=>console.error(e.message));
    await page.route('**/intro-capture.html',r=>r.fulfill({contentType:'text/html',
      body:'<!doctype html><script src="./vendor/three.min.js"></script><script src="./vendor/GLTFLoader.js"></script>'}));
    // Expose the exact loaders inside this isolated capture only. No runtime
    // loader or application behaviour is patched on disk.
    await page.route('**/src/scene-webgl.js',async r=>{
      const source=await fs.readFile(path.join(root,'src','scene-webgl.js'),'utf8');
      await r.fulfill({contentType:'text/javascript',body:source+'\nexport {loadCampusAArchitecture,loadCampusELiteFloors};'});
    });
    await page.goto(origin+'/intro-capture.html');
    await fs.mkdir(output,{recursive:true});
    const views={};
    for(const id of ['A','E']) {
      const {data,full,section}=await page.evaluate(render,id);
      views[id]=data;
      console.log(id,JSON.stringify(data));
      for(const [kind,b64] of Object.entries({full,section})) {
        await fs.writeFile(path.join(output,id+'-'+kind+'.webp'),Buffer.from(b64,'base64'));
      }
    }
    await fs.writeFile(path.join(root,'src','intro-views.js'),
      '// Generated by tools/render-intro-models.cjs using the same cameras as the WebP assets.\nexport const campusViews = '+JSON.stringify(views,null,2)+';\n');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
