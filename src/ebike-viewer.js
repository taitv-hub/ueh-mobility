// Interactive 3D Campus Link E-bike viewer using locally vendored Three.js.
// Loads GLB lazily only when visible, pauses rotation permanently on interaction,
// suspends when offscreen/hidden, and projects live Codex route-map canvas onto PhoneScreen.

const COPY = {
  vi: {
    canvasLabel: 'Mô hình 3D xe đạp điện Campus Link',
    posterAlt: 'Xe đạp điện Campus Link có giá đỡ điện thoại trên ghi-đông',
    reset: 'Đặt lại góc nhìn',
    rotateOn: 'Đang xoay nhẹ',
    rotateOff: 'Xoay tự động',
    hint: 'Kéo để xoay · Chụm để thu phóng',
    callouts: [
      { id: 'battery', title: 'Pin gắn thân xe', body: 'Pin cấp điện cho hệ thống trợ lực khi đạp.' },
      { id: 'cradle', title: 'Giá đỡ ghi-đông', body: 'Gắn điện thoại để xem chỉ đường mà không cần cầm tay.' },
      { id: 'screen', title: 'Màn hình chỉ đường', body: 'Theo dõi tuyến tới điểm đến. Nếu xe gặp sự cố, dừng ở nơi an toàn rồi chọn Báo lỗi trong app.' },
    ],
  },
  en: {
    canvasLabel: 'Campus Link 3D e-bike viewer',
    posterAlt: 'Campus Link e-bike with handlebar phone cradle',
    reset: 'Reset view',
    rotateOn: 'Rotating',
    rotateOff: 'Auto-rotate',
    hint: 'Drag to orbit · Pinch to zoom',
    callouts: [
      { id: 'battery', title: 'Frame battery', body: 'The battery powers pedal assistance.' },
      { id: 'cradle', title: 'Handlebar cradle', body: 'Mount your phone to follow directions hands-free.' },
      { id: 'screen', title: 'Route screen', body: 'Follow the route to your destination. If the bike develops a fault, stop somewhere safe and report the issue in the app.' },
    ],
  },
};

let vendorLibsPromise = null;
function loadVendorThree() {
  if (window.THREE?.OrbitControls && window.THREE?.GLTFLoader) {
    return Promise.resolve(window.THREE);
  }
  if (!vendorLibsPromise) {
    const scripts = ['three.min.js', 'OrbitControls.js', 'GLTFLoader.js'];
    vendorLibsPromise = scripts
      .reduce(
        (prev, name) =>
          prev.then(
            () =>
              new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = new URL(`../vendor/${name}`, import.meta.url).href;
                script.onload = resolve;
                script.onerror = () => reject(new Error(`Failed loading vendor/${name}`));
                document.head.append(script);
              })
          ),
        Promise.resolve()
      )
      .then(() => {
        if (!window.THREE?.OrbitControls || !window.THREE?.GLTFLoader) {
          throw new Error('Missing Three.js controls/loader');
        }
        return window.THREE;
      })
      .catch((err) => {
        vendorLibsPromise = null;
        throw err;
      });
  }
  return vendorLibsPromise;
}

function hasWebGL() {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl');
    const ok = Boolean(gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return ok;
  } catch {
    return false;
  }
}

function isHostDisplayed(host) {
  if (!host?.isConnected) return false;
  if (host.closest('[hidden]')) return false;
  const rect = host.getBoundingClientRect();
  return rect.width > 10 && rect.height > 10;
}

function applyTexColorSpace(THREE, tex) {
  if ('SRGBColorSpace' in THREE) {
    tex.colorSpace = THREE.SRGBColorSpace;
  } else if ('sRGBEncoding' in THREE) {
    tex.encoding = THREE.sRGBEncoding;
  }
}

export async function mountEbikeViewer(host, { lang = 'vi', mapCanvas = null, disableWebGL = false } = {}) {
  if (!host) {
    return {
      dispose() {},
      setLanguage() {},
      setMapCanvas() {},
      reset() {},
    };
  }

  let currentLang = lang === 'en' ? 'en' : 'vi';
  let currentMapCanvas = mapCanvas || null;
  let disposed = false;
  let loaded = false;
  let loading = false;
  let inViewport = !('IntersectionObserver' in window);

  const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let autoRotateEnabled = !(reducedMotionQuery?.matches);
  let lockedPausedByUser = false;

  const modelUrl = new URL('../assets/models/campus-link-ebike.glb', import.meta.url).href;
  const previewUrl = new URL('../assets/previews/ebike.png', import.meta.url).href;

  // Build crisp non-blocking UI shell around existing or fresh poster
  const existingPoster = host.querySelector('.ebv-poster');
  const stage = document.createElement('div');
  stage.className = 'ebv-stage';

  const poster = existingPoster || document.createElement('img');
  poster.className = 'ebv-poster';
  poster.src = previewUrl;
  poster.loading = 'eager';

  const canvas = document.createElement('canvas');
  canvas.className = 'ebv-canvas';
  canvas.setAttribute('role', 'img');

  stage.append(poster, canvas);

  const controlsBar = document.createElement('div');
  controlsBar.className = 'ebv-controls';
  controlsBar.innerHTML = `
    <div class="ebv-btn-group">
      <button type="button" class="ebv-btn" data-ebv-reset></button>
      <button type="button" class="ebv-btn" data-ebv-rotate aria-pressed="false"></button>
    </div>
    <p class="ebv-hint" data-ebv-hint></p>
  `;

  const calloutsList = document.createElement('ul');
  calloutsList.className = 'ebv-callouts';
  const partCaption=document.createElement('p');
  partCaption.className='ebv-part-caption';
  partCaption.setAttribute('role','status');

  host.replaceChildren(stage, controlsBar, calloutsList,partCaption);
  delete host.dataset.ebvReady;
  host.dataset.ebvMoving='false';

  const resetBtn = controlsBar.querySelector('[data-ebv-reset]');
  const rotateBtn = controlsBar.querySelector('[data-ebv-rotate]');
  const hintEl = controlsBar.querySelector('[data-ebv-hint]');

  // WebGL state populated lazily once visible
  let THREE = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let controls = null;
  let bikeGroup = null;
  let phoneScreenMesh = null;
  let canvasTexture = null;
  let ownedMat = null;
  let standbyMat = null;
  let loadedResources = [];
  let rafId = 0;
  let lastFrameMs = 0;
  const partMeshes=new Map();
  let activePart='',cameraTransition=null;

  // Default 3/4 rider-side elevated camera framing full bike and handlebar phone
  const DEFAULT_CAM_POS = [-1.48, 1.24, 1.76];
  const DEFAULT_TARGET = [0.04, 0.56, 0.0];

  function syncToolbarText() {
    const t = COPY[currentLang];
    poster.alt = t.posterAlt;
    canvas.setAttribute('aria-label', t.canvasLabel);
    resetBtn.textContent = t.reset;
    hintEl.textContent = t.hint;
    const isRotating = autoRotateEnabled && !lockedPausedByUser && !(reducedMotionQuery?.matches);
    rotateBtn.textContent = isRotating ? t.rotateOn : t.rotateOff;
    rotateBtn.setAttribute('aria-pressed', String(isRotating));
    calloutsList.innerHTML = t.callouts
      .map((item) => `<li><button type="button" class="ebv-callout" data-ebv-part="${item.id}" aria-pressed="${activePart===item.id}"><strong>${item.title}</strong></button></li>`)
      .join('');
    partCaption.hidden=!activePart;
    partCaption.textContent=t.callouts.find(p=>p.id===activePart)?.body||'';
    host.dataset.ebvPart=activePart;
  }

  function focusPart(id) {
    if(!COPY.vi.callouts.some(p=>p.id===id))return;
    activePart=id;pauseForeverOnInteraction();syncToolbarText();
    const mesh=partMeshes.get(id);
    if(!mesh||!camera||!controls)return;
    scene.updateMatrixWorld(true);
    const center=new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
    let direction;
    if(id==='screen'||id==='cradle'){
      const phone=partMeshes.get('screen');
      direction=new THREE.Vector3().fromBufferAttribute(phone.geometry.attributes.normal,0)
        .applyQuaternion(phone.getWorldQuaternion(new THREE.Quaternion())).normalize();
    }else direction=new THREE.Vector3(-1,.55,1.25).applyQuaternion(bikeGroup.quaternion).normalize();
    const distance=id==='screen'?.24:id==='cradle'?.42:.68;
    controls.minDistance=.12;
    const position=center.clone().addScaledVector(direction,distance);
    cameraTransition={start:performance.now(),from:camera.position.clone(),to:position,fromTarget:controls.target.clone(),target:center};
    host.dataset.ebvMoving='true';
    if(reducedMotionQuery?.matches){camera.position.copy(position);controls.target.copy(center);cameraTransition=null;host.dataset.ebvMoving='false';renderOnce();}
    scheduleRender();
  }
  calloutsList.addEventListener('click',event=>{
    const button=event.target.closest('[data-ebv-part]');
    if(button)focusPart(button.dataset.ebvPart);
  });

  function applyPhoneTexture(nextCanvas) {
    currentMapCanvas = nextCanvas || null;
    if (!phoneScreenMesh || !THREE) return;

    if (currentMapCanvas) {
      if (canvasTexture && canvasTexture.image === currentMapCanvas) {
        canvasTexture.needsUpdate = true;
      } else {
        canvasTexture?.dispose();
        canvasTexture = new THREE.CanvasTexture(currentMapCanvas);
        applyTexColorSpace(THREE, canvasTexture);
        // The GLB exporter has already converted Blender UVs to glTF (top V=0).
        canvasTexture.flipY = false;
        canvasTexture.minFilter = THREE.LinearFilter;
        canvasTexture.magFilter = THREE.LinearFilter;
        canvasTexture.anisotropy = Math.min(4, renderer?.capabilities?.getMaxAnisotropy?.() || 1);
        canvasTexture.needsUpdate = true;
      }
      if (!ownedMat) {
        ownedMat = new THREE.MeshStandardMaterial({
          map: canvasTexture,
          emissiveMap: canvasTexture,
          emissive: 0xffffff,
          emissiveIntensity: 0.72,
          roughness: 0.35,
          metalness: 0.02,
        });
      } else {
        ownedMat.map = canvasTexture;
        ownedMat.emissiveMap = canvasTexture;
        ownedMat.needsUpdate = true;
      }
      phoneScreenMesh.material = ownedMat;
    } else if (standbyMat) {
      phoneScreenMesh.material = standbyMat;
    }
  }

  function canRenderLoop() {
    return !disposed && loaded && !document.hidden && inViewport && isHostDisplayed(host);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameMs = 0;
  }

  function scheduleRender() {
    if (canRenderLoop()) {
      if (!rafId) rafId = requestAnimationFrame(renderFrame);
    } else {
      stopLoop();
    }
  }

  function renderOnce() {
    if (!disposed && renderer && scene && camera) {
      controls?.update();
      renderer.render(scene, camera);
    }
  }

  function renderFrame(nowMs = performance.now()) {
    rafId = 0;
    if (!canRenderLoop()) return;
    const dt = lastFrameMs ? Math.min(0.08, (nowMs - lastFrameMs) / 1000) : 0;
    lastFrameMs = nowMs;

    if (bikeGroup && autoRotateEnabled && !lockedPausedByUser && !(reducedMotionQuery?.matches)) {
      bikeGroup.rotation.y += dt * 0.22;
    }
    if (canvasTexture && currentMapCanvas) {
      canvasTexture.needsUpdate = true;
    }
    if(cameraTransition){
      const t=Math.min(1,(nowMs-cameraTransition.start)/650),ease=1-(1-t)**3;
      camera.position.lerpVectors(cameraTransition.from,cameraTransition.to,ease);
      controls.target.lerpVectors(cameraTransition.fromTarget,cameraTransition.target,ease);
      if(t===1){cameraTransition=null;host.dataset.ebvMoving='false';}
    }

    renderOnce();
    rafId = requestAnimationFrame(renderFrame);
  }

  function pauseForeverOnInteraction() {
    if (!lockedPausedByUser || autoRotateEnabled) {
      lockedPausedByUser = true;
      autoRotateEnabled = false;
      syncToolbarText();
    }
  }

  function resetCameraAndBike() {
    activePart='';cameraTransition=null;host.dataset.ebvMoving='false';
    lockedPausedByUser = false;
    autoRotateEnabled = !(reducedMotionQuery?.matches);
    if (bikeGroup) bikeGroup.rotation.y = 0;
    if (camera && controls) {
      camera.position.set(...DEFAULT_CAM_POS);
      controls.minDistance=.65;
      controls.target.set(...DEFAULT_TARGET);
      controls.update();
    }
    syncToolbarText();
    renderOnce();
    scheduleRender();
  }

  function resizeViewer() {
    if (!renderer || !camera || disposed) return;
    const width = Math.max(200, stage.clientWidth);
    const height = Math.max(150, stage.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderOnce();
  }

  async function initSceneIfNeeded() {
    if (disposed || loaded || loading || !isHostDisplayed(host) || !inViewport) return;
    if (disableWebGL || !hasWebGL()) {
      controlsBar.hidden = true;
      host.dataset.ebvReady='fallback';
      return;
    }
    loading = true;
    try {
      THREE = await loadVendorThree();
      if (disposed) return;

      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'default' });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      if ('SRGBColorSpace' in THREE) renderer.outputColorSpace = THREE.SRGBColorSpace;
      else if ('sRGBEncoding' in THREE) renderer.outputEncoding = THREE.sRGBEncoding;

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0xeef4f3);
      scene.fog = new THREE.Fog(0xeef4f3, 3.0, 7.2);

      camera = new THREE.PerspectiveCamera(40, 1.5, 0.1, 40);
      camera.position.set(...DEFAULT_CAM_POS);

      controls = new THREE.OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.minDistance = 0.65;
      controls.maxDistance = 4.2;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.target.set(...DEFAULT_TARGET);
      controls.update();

      controls.addEventListener('start', pauseForeverOnInteraction);

      // Clean neutral studio lighting
      scene.add(new THREE.HemisphereLight(0xffffff, 0xc9d8d6, 0.95));
      const key = new THREE.DirectionalLight(0xfffaf2, 0.95);
      key.position.set(-2.4, 3.6, 2.8);
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xdff0f2, 0.45);
      fill.position.set(2.8, 2.0, -2.2);
      scene.add(fill);

      // Soft studio floor blending seamlessly into horizon
      const floorGeo = new THREE.CircleGeometry(7.0, 48);
      const floorMat = new THREE.MeshStandardMaterial({ color: 0xe6eeed, roughness: 0.95, metalness: 0.0 });
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = -0.002;
      scene.add(floorMesh);
      loadedResources.push(floorGeo, floorMat);

      const loader = new THREE.GLTFLoader();
      const gltf = await loader.loadAsync(modelUrl);
      if (disposed) {
        gltf.scene.traverse((obj) => {
          if (obj.isMesh) {
            obj.geometry?.dispose();
            obj.material?.dispose();
          }
        });
        return;
      }

      bikeGroup = new THREE.Group();
      bikeGroup.add(gltf.scene);
      scene.add(bikeGroup);

      standbyMat = new THREE.MeshStandardMaterial({
        color: 0x0e3b42,
        emissive: 0x10474f,
        emissiveIntensity: 0.45,
        roughness: 0.32,
        metalness: 0.05,
      });
      loadedResources.push(standbyMat);

      gltf.scene.traverse((obj) => {
        if (!obj.isMesh) return;
        if (obj.name === 'PhoneScreen') {
          phoneScreenMesh = obj;
          partMeshes.set('screen',obj);
        }
        if(obj.name==='FrameBatteryPack')partMeshes.set('battery',obj);
        if(obj.name==='HandlebarPhoneCradle')partMeshes.set('cradle',obj);
        if (obj.geometry) loadedResources.push(obj.geometry);
        if (Array.isArray(obj.material)) loadedResources.push(...obj.material);
        else if (obj.material) loadedResources.push(obj.material);
      });

      applyPhoneTexture(currentMapCanvas);

      loaded = true;
      loading = false;
      host.dataset.ebvReady = 'true';
      resizeViewer();
      if(activePart)focusPart(activePart);
      scheduleRender();
    } catch {
      loading = false;
      controlsBar.hidden = true;
    }
  }

  // User actions
  resetBtn.addEventListener('click', resetCameraAndBike);
  rotateBtn.addEventListener('click', () => {
    if (reducedMotionQuery?.matches) return;
    if (lockedPausedByUser || !autoRotateEnabled) {
      lockedPausedByUser = false;
      autoRotateEnabled = true;
    } else {
      autoRotateEnabled = false;
    }
    syncToolbarText();
    scheduleRender();
  });

  const onCanvasPointerDown = () => {cameraTransition=null;host.dataset.ebvMoving='false';pauseForeverOnInteraction();};
  const onCanvasWheel = () => pauseForeverOnInteraction();
  canvas.addEventListener('pointerdown', onCanvasPointerDown, { passive: true });
  canvas.addEventListener('wheel', onCanvasWheel, { passive: true });

  const io =
    'IntersectionObserver' in window
      ? new IntersectionObserver(
          (entries) => {
            inViewport = Boolean(entries[0]?.isIntersecting);
            if (inViewport) initSceneIfNeeded();
            scheduleRender();
          },
          { threshold: 0.05 }
        )
      : null;
  io?.observe(host);

  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => {
    initSceneIfNeeded();
    resizeViewer();
  }) : null;
  ro?.observe(stage);

  // Observe hidden attribute toggles on ancestors (#ebike-intro, #route-setup)
  const hiddenMutationObserver = new MutationObserver(() => {
    initSceneIfNeeded();
    scheduleRender();
  });
  let cursor = host;
  while (cursor && cursor !== document.documentElement) {
    hiddenMutationObserver.observe(cursor, { attributes: true, attributeFilter: ['hidden', 'style', 'class'] });
    cursor = cursor.parentElement;
  }

  const onVisibilityChange = () => scheduleRender();
  document.addEventListener('visibilitychange', onVisibilityChange);

  syncToolbarText();
  initSceneIfNeeded();

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      stopLoop();
      io?.disconnect();
      ro?.disconnect();
      hiddenMutationObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvas.removeEventListener('pointerdown', onCanvasPointerDown);
      canvas.removeEventListener('wheel', onCanvasWheel);
      controls?.removeEventListener('start', pauseForeverOnInteraction);
      controls?.dispose();
      canvasTexture?.dispose();
      ownedMat?.dispose();
      for (const res of loadedResources) res?.dispose?.();
      loadedResources = [];
      renderer?.dispose();
      host.replaceChildren();
      delete host.dataset.ebvReady;
    },
    setLanguage(nextLang) {
      currentLang = nextLang === 'en' ? 'en' : 'vi';
      syncToolbarText();
    },
    setMapCanvas(nextCanvas) {
      applyPhoneTexture(nextCanvas);
      renderOnce();
    },
    reset() {
      resetCameraAndBike();
    },
  };
}
