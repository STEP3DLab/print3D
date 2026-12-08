import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const stage = document.querySelector('.stage');
const viewport = document.querySelector('#viewport');
const canvas = document.querySelector('#model-canvas');
const notice = document.querySelector('#viewer-status');
const switch3d = document.querySelector('#tab-model');
const switchDrawing = document.querySelector('#tab-drawing');
const hint = document.querySelector('#view-hint');
const materials = [...document.querySelectorAll('[data-finish]')];
let mode = 'model';
let renderFinish;
let drawScene;
let resetCamera;
let changeZoom;

function selectView(nextMode) {
  mode = nextMode;
  const drawing = mode === 'drawing';
  stage.dataset.view = mode;
  switch3d.setAttribute('aria-pressed', String(!drawing));
  switchDrawing.setAttribute('aria-pressed', String(drawing));
  document.querySelector('#sheet').hidden = !drawing;
  viewport.hidden = drawing;
  document.querySelector('#tools-model').hidden = drawing;
  document.querySelector('#open-sheet').hidden = !drawing;
  hint.textContent = drawing ? 'Продольный разрез и вид сверху' : 'Потяните, чтобы повернуть';
  if (!drawing) drawScene?.();
}

switch3d.addEventListener('click', () => selectView('model'));
switchDrawing.addEventListener('click', () => selectView('drawing'));
document.querySelector('#view-drawing').addEventListener('click', () => {
  selectView('drawing');
  document.querySelector('#model').scrollIntoView({behavior:'smooth', block:'start'});
  switchDrawing.focus({preventScroll:true});
});

async function toggleFullScreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (stage.classList.contains('expanded')) stage.classList.remove('expanded');
    else if (stage.requestFullscreen && document.fullscreenEnabled) await stage.requestFullscreen();
    else stage.classList.add('expanded');
  } catch { stage.classList.toggle('expanded'); }
  syncFullscreen();
}
function syncFullscreen() {
  const on = !!document.fullscreenElement || stage.classList.contains('expanded');
  const control = document.querySelector('#fullscreen');
  control.setAttribute('aria-pressed', String(on));
  control.setAttribute('aria-label', on ? 'Закрыть полный экран' : 'На весь экран');
  document.body.classList.toggle('has-expanded', stage.classList.contains('expanded'));
}
document.querySelector('#fullscreen').addEventListener('click', toggleFullScreen);
document.addEventListener('fullscreenchange', syncFullscreen);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && stage.classList.contains('expanded')) {
    stage.classList.remove('expanded');
    syncFullscreen();
  }
});
document.querySelector('#reset').addEventListener('click', () => resetCamera?.());
document.querySelector('#zoom-in').addEventListener('click', () => changeZoom?.(0.83));
document.querySelector('#zoom-out').addEventListener('click', () => changeZoom?.(1.20));
for (const option of materials) {
  option.addEventListener('click', () => {
    if (mode !== 'model') selectView('model');
    for (const button of materials) button.setAttribute('aria-pressed', String(button === option));
    document.querySelector('#finish-name').textContent = option.dataset.finish === 'glaze' ? 'Роспись' : 'Без росписи';
    renderFinish?.(option.dataset.finish);
  });
}
const links = [...document.querySelectorAll('.navlinks a')];
function markNavigation(id) {
  for (const link of links) {
    if (link.hash === '#' + id) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
}
for (const link of links) link.addEventListener('click', () => markNavigation(link.hash.slice(1)));
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    const current = entries.find(item => item.isIntersecting && item.target.id === 'model');
    if (current) markNavigation('model');
    else if (entries.some(item=>item.isIntersecting)) {
      markNavigation(location.hash === '#print' ? 'print' : 'dimensions');
    }
  }, {rootMargin:'-8% 0px -39% 0px'});
  for (const id of ['model','dimensions','print']) observer.observe(document.querySelector('#'+id));
}

function contactShadow(scene) {
  const pad = document.createElement('canvas');
  pad.width = pad.height = 192;
  const ctx = pad.getContext('2d');
  const grad = ctx.createRadialGradient(96,96,12,96,96,96);
  grad.addColorStop(0, 'rgba(47,40,31,.47)');
  grad.addColorStop(.42, 'rgba(54,45,32,.38)');
  grad.addColorStop(.7, 'rgba(65,57,44,.12)');
  grad.addColorStop(1, 'rgba(71,64,55,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0,0,192,192);
  const tex = new THREE.CanvasTexture(pad);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false});
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(137,107),mat);
  shadow.rotation.x = -Math.PI/2;
  shadow.position.set(5,-.26,-2);
  shadow.renderOrder = -1;
  scene.add(shadow);
  return shadow;
}

async function startViewer() {
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true, powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;
  renderer.setClearColor(0x000000,0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const scene = new THREE.Scene();
  const studio = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(studio,.035);
  scene.environment = environment.texture;
  scene.environmentIntensity = .58;
  studio.dispose();
  pmrem.dispose();

  const sky = new THREE.HemisphereLight(0xfff6e8,0x999386,1.0);
  scene.add(sky);
  const light = new THREE.DirectionalLight(0xfff4e0,2.0);
  light.position.set(-70,285,133);
  light.castShadow = true;
  Object.assign(light.shadow.camera,{left:-115,right:115,top:125,bottom:-110,near:2,far:500});
  light.shadow.mapSize.set(1024,1024);
  light.shadow.bias = -.00045;
  light.shadow.normalBias = .12;
  light.shadow.radius = 13;
  light.shadow.blurSamples = 10;
  light.shadow.camera.updateProjectionMatrix();
  scene.add(light);
  const fill = new THREE.DirectionalLight(0xe9efff,.75);
  fill.position.set(96,96,-130);
  scene.add(fill);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1100,1100),new THREE.ShadowMaterial({opacity:.085}));
  floor.rotation.x = -Math.PI/2;
  floor.position.y = -.48;
  floor.receiveShadow = true;
  scene.add(floor);
  const contact = contactShadow(scene);
  const camera = new THREE.PerspectiveCamera(30,1,1,2200);
  const controls = new OrbitControls(camera,canvas);
  controls.enableDamping = true;
  controls.dampingFactor = .095;
  controls.enablePan = false;
  controls.rotateSpeed = .69;
  controls.zoomSpeed = .9;
  controls.minPolarAngle = .05;
  controls.maxPolarAngle = Math.PI-.05;
  const center = new THREE.Vector3(12,44,0);
  const home = new THREE.Vector3(.245,.525,1).normalize();
  let homeDistance = 270;
  let frame = 0;
  let ready = false;
  function requestFrame() {
    if (!frame && mode === 'model' && !document.hidden) frame = requestAnimationFrame(paint);
  }
  function paint() {
    frame = 0;
    controls.update();
    const above = THREE.MathUtils.smoothstep(camera.position.y,3,31);
    contact.material.opacity = above;
    floor.material.opacity = .085*above;
    renderer.render(scene,camera);
  }
  function fit(current=false) {
    if (!viewport.clientWidth || !viewport.clientHeight) return;
    const w=viewport.clientWidth,h=viewport.clientHeight;
    camera.aspect = w/h;
    const before = homeDistance;
    homeDistance = Math.max(74,73/camera.aspect)/Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
    controls.minDistance = homeDistance*.56;
    controls.maxDistance = homeDistance*2.1;
    if (current) camera.position.sub(controls.target).multiplyScalar(homeDistance/before).add(controls.target);
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    requestFrame();
  }
  resetCamera = () => {
    controls.reset();
    controls.target.copy(center);
    camera.position.copy(home).multiplyScalar(homeDistance).add(center);
    camera.lookAt(center);
    controls.update();
    requestFrame();
  };
  changeZoom = multiplier => {
    const offset=camera.position.clone().sub(controls.target);
    const distance=THREE.MathUtils.clamp(offset.length()*multiplier, controls.minDistance, controls.maxDistance);
    camera.position.copy(offset.setLength(distance).add(controls.target));
    controls.update();
    requestFrame();
  };
  fit();
  resetCamera();
  controls.saveState();
  const observer = new ResizeObserver(() => fit(true));
  observer.observe(viewport);
  controls.addEventListener('change',requestFrame);
  document.addEventListener('visibilitychange',requestFrame);
  drawScene = () => { fit(true); requestFrame(); };
  canvas.addEventListener('keydown',event=>{
    const key = event.key;
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','0','Home'].includes(key)) return;
    event.preventDefault();
    if (key==='+' || key==='=') return changeZoom(.85);
    if (key==='-') return changeZoom(1.17);
    if (key==='0' || key==='Home') return resetCamera();
    const pole = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    if (key==='ArrowLeft' || key==='ArrowRight') pole.theta+=(key==='ArrowLeft'?-1:1)*.14;
    else pole.phi=THREE.MathUtils.clamp(pole.phi+(key==='ArrowUp'?-1:1)*.12,controls.minPolarAngle,controls.maxPolarAngle);
    camera.position.setFromSpherical(pole).add(controls.target);
    controls.update();
    requestFrame();
  });

  const model = await new GLTFLoader().loadAsync('./assets/mug.glb');
  const ceramic = new THREE.MeshStandardMaterial({color:0xe5e0d2,roughness:.63,metalness:0});
  const pieces=[];
  model.scene.traverse(node=>{
    if (!node.isMesh) return;
    node.castShadow=true;
    node.receiveShadow=true;
    if (node.material.map) node.material.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    pieces.push({node,glaze:node.material});
  });
  model.scene.scale.setScalar(1000);
  scene.add(model.scene);
  renderFinish = finish => {
    for (const {node,glaze} of pieces) node.material = finish === 'glaze' ? glaze : ceramic;
    requestFrame();
  };
  const chosen = materials.find(button=>button.getAttribute('aria-pressed')==='true');
  renderFinish(chosen?.dataset.finish || 'glaze');
  paint();
  ready = true;
  stage.dataset.ready='true';
  notice.hidden = true;
  for (const tool of document.querySelectorAll('[data-requires-model]')) tool.disabled=false;
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    if (ready) showFallback();
  });
  canvas.addEventListener('webglcontextrestored',()=> {
    stage.dataset.ready='true';
    notice.hidden=true;
    for (const tool of document.querySelectorAll('[data-requires-model]')) tool.disabled=false;
    requestFrame();
  });
}

function showFallback() {
  stage.dataset.ready = 'fallback';
  notice.textContent = 'Статичный вид. Для вращения включите WebGL.';
  notice.hidden = false;
  for (const tool of document.querySelectorAll('[data-requires-model]')) tool.disabled=true;
  hint.textContent = 'Чертёж и файлы модели доступны';
}
startViewer().catch(error => {
  console.error('3D viewer:',error);
  showFallback();
});
