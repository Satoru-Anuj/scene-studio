import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CityWorld } from './world.js';
import { FirstPersonController, RoadNavigator, TaxiRide } from './explorer.js';
import { project, unproject } from './geo.js';

const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const scene=new THREE.Scene();scene.background=new THREE.Color(0x0a1825);scene.fog=new THREE.Fog(0x0a1825,18000,90000);
const camera=new THREE.PerspectiveCamera(48,innerWidth/innerHeight,.5,180000);
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;$('stage').appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xc8dce6,0x34413f,1.25));
const sun=new THREE.DirectionalLight(0xffe4c2,2);sun.position.set(-12000,22000,16000);sun.castShadow=true;
sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-18000;sun.shadow.camera.right=18000;sun.shadow.camera.top=18000;sun.shadow.camera.bottom=-18000;scene.add(sun);
const fill=new THREE.AmbientLight(0x8caabe,.42);scene.add(fill);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(120000,120000),new THREE.MeshStandardMaterial({color:0x596b63,roughness:1}));
ground.rotation.x=-Math.PI/2;ground.position.y=-.55;ground.receiveShadow=true;scene.add(ground);
const sea=new THREE.Mesh(new THREE.PlaneGeometry(36000,120000),new THREE.MeshStandardMaterial({color:0x123e56,roughness:.22,metalness:.25}));
sea.rotation.x=-Math.PI/2;sea.position.set(-24000,-.42,5000);sea.receiveShadow=true;scene.add(sea);
const coastGlow=new THREE.Mesh(new THREE.PlaneGeometry(10000,120000),new THREE.MeshBasicMaterial({color:0x356d7c,transparent:true,opacity:.10}));
coastGlow.rotation.x=-Math.PI/2;coastGlow.position.set(-8000,-.39,5000);scene.add(coastGlow);
const poiSpawn=project(72.8347,18.9220);camera.position.set(poiSpawn.x+520,520,poiSpawn.z+680);
const orbit=new OrbitControls(camera,renderer.domElement);orbit.target.set(poiSpawn.x,0,poiSpawn.z);
orbit.enableDamping=true;orbit.dampingFactor=.06;orbit.minDistance=3;orbit.maxDistance=60000;orbit.maxPolarAngle=Math.PI/2.04;orbit.update();

let selected=null,mode='city',lighting='DAY',weather='CLEAR';
const layers={buildings:true,roads:true,rail:true,water:true,green:true,landmarks:true};
const world=new CityWorld(scene,txt=>{$('dataStatus').textContent=txt;$('dataStatus').title=txt;},f=>selectFeature(f));
window.MumbaiGeo={project,unproject};
let walker=null,taxi=null,routeNavigator=null,driveKeys=new Set(),rain=null,train=null,routeVisual=null,frame=0,toastTimer;
const clock=new THREE.Clock();
function toast(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600);}
function labelConfidence(v){return v==='tagged'?'TAGGED HEIGHT':v==='derived-from-levels'?'HEIGHT FROM FLOORS':v==='estimated-default'?'ESTIMATED HEIGHT':v==='reference'?'REFERENCE POSITION':'SOURCE GEOMETRY';}
function setDetail(f){
 selected=f;$('detail').classList.toggle('hidden',!f);if(!f)return;
 $('detailName').textContent=f.name||f.properties?.name||f.category||'Map feature';
 $('detailCategory').textContent=f.category||f.properties?._category||f.type||'LOCATION';
 $('detailDistrict').textContent=f.district||f.zone||'Mumbai';
 $('detailDescription').textContent=f.description||f.properties?.description||'OpenStreetMap feature. Geometry and tags are shown from the source data; missing details are not inferred.';
 $('detailSource').textContent=f.confidence?labelConfidence(f.confidence):'OPENSTREETMAP FEATURE';
 $('detailMeta').textContent=f.properties?('OSM '+(f.properties._osm_type||'feature')+'/'+(f.properties._osm_id||'')+' · '+(f.properties._source||'OpenStreetMap')):(f.lon&&f.lat?String(f.lat.toFixed(5))+', '+String(f.lon.toFixed(5)):'');
}
function selectFeature(f){setDetail(f);if(f.lon&&f.lat)focus(f);else if(f.world)focusWorld(f.world);}
function focusWorld(pos){
 if(mode==='walk'&&walker)walker.exit();mode='city';setModeUI();orbit.enabled=true;
 const target=new THREE.Vector3(pos.x,0,pos.z),dir=new THREE.Vector3(800,850,1100);
 camera.position.copy(target.clone().add(dir));orbit.target.copy(target);orbit.update();
 world.loadAround(pos.x,pos.z,1);
}
function focus(p){const pos=project(p.lon,p.lat);focusWorld(pos);}
function poiButton(p){
 const b=document.createElement('button');b.className='place';
 b.innerHTML='<span class="place-glyph">⌖</span><span class="place-copy"><strong></strong><small></small></span><span class="place-go">›</span>';
 b.querySelector('strong').textContent=p.name;b.querySelector('small').textContent=p.district+' · '+p.category;
 b.addEventListener('click',()=>{ const streetLink=$('streetImmersionLink');if(streetLink)streetLink.href='./street.html?area='+encodeURIComponent(p.district)+'&place='+encodeURIComponent(p.name);$('destination').value=p.id;selectFeature(p);focus(p); });return b;
}
function renderPOIs(query=''){
 const list=$('placeList');list.innerHTML='';
 const results=world.poi.filter(p=>(p.name+' '+p.district+' '+p.category).toLowerCase().includes(query.toLowerCase()));
 const groups=new Map();results.forEach(p=>{if(!groups.has(p.district))groups.set(p.district,[]);groups.get(p.district).push(p);});
 for(const [district,items] of groups){const title=document.createElement('div');title.className='group-title';title.textContent=district;list.appendChild(title);items.forEach(p=>list.appendChild(poiButton(p)));}
 $('resultCount').textContent=results.length+' PLACES';
}
function setModeUI(){
 document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));
 $('viewName').textContent=mode==='city'?'CITY EXPLORER':mode==='walk'?'STREET EXPLORER':mode==='drive'?'TAXI JOURNEY':'TRANSIT EXPERIENCE';
 $('walkHint').classList.toggle('hidden',mode!=='walk');$('driveHud').classList.toggle('visible',mode==='drive');$('routePanel').classList.toggle('hidden',mode!=='drive');
}
function enterWalk(){
 if(!walker)return;const p=selected?.lon?project(selected.lon,selected.lat):poiSpawn;
 const offsets=[[0,0],[8,0],[-8,0],[0,8],[0,-8],[14,12],[-14,12],[14,-12],[-14,-12]];
 const spawn=offsets.map(o=>({x:p.x+o[0],z:p.z+o[1]})).find(q=>!walker.blocked(q.x,q.z))||p;
 orbit.enabled=false;mode='walk';setModeUI();walker.enter(spawn);
 toast('Click the 3D view to lock the mouse · WASD to walk · Esc to exit');
}
function exitWalk(){if(walker)walker.exit();orbit.enabled=true;mode='city';setModeUI();}
function setLighting(next){
 lighting=next;
 if(next==='DAY'){scene.background.set(0x0a1825);scene.fog.color.set(0x0a1825);sun.intensity=2;sun.color.set(0xffe4c2);fill.intensity=.42;renderer.toneMappingExposure=1.08;}
 else if(next==='SUNSET'){scene.background.set(0x342b3a);scene.fog.color.set(0x443746);sun.intensity=1.2;sun.color.set(0xffb67e);fill.intensity=.32;renderer.toneMappingExposure=1.0;}
 else{scene.background.set(0x050b16);scene.fog.color.set(0x081423);sun.intensity=.2;sun.color.set(0x8ba4cc);fill.intensity=.22;renderer.toneMappingExposure=.82;}
 $('lightLabel').textContent=next;
}
function setWeather(next){
 weather=next;
 if(next==='RAIN'&&!rain){
  const geo=new THREE.BufferGeometry(),count=1800,positions=new Float32Array(count*3);
  for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*3000;positions[i*3+1]=Math.random()*900+30;positions[i*3+2]=(Math.random()-.5)*3000;}
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  rain=new THREE.Points(geo,new THREE.PointsMaterial({color:0x8fb7cb,size:2,transparent:true,opacity:.45,depthWrite:false}));scene.add(rain);
 }
 if(next==='CLEAR'&&rain){scene.remove(rain);rain.geometry.dispose();rain.material.dispose();rain=null;}
 $('weatherCycle').textContent=next==='RAIN'?'RAIN ON':'CLEAR WEATHER';
}
function makeTaxiMode(){
 if(!routeNavigator)routeNavigator=new RoadNavigator(world);if(!taxi)taxi=new TaxiRide(scene);
 const fromPoi=world.poi.find(p=>p.id===$('origin').value)||world.poi.find(p=>p.id==='marine');
 const targetPoi=world.poi.find(p=>p.id===$('destination').value)||world.poi.find(p=>p.id==='gateway');
 if(!fromPoi||!targetPoi){toast('Choose both an origin and a destination');return;}
 const from=project(fromPoi.lon,fromPoi.lat),to=project(targetPoi.lon,targetPoi.lat);
 if(fromPoi.id===targetPoi.id){toast('Choose two different locations');return;}
 Promise.all([world.loadAround(from.x,from.z,2,{blocking:true}),world.loadAround(to.x,to.z,2,{blocking:true}),world.loadCorridor(from.x,from.z,to.x,to.z)]).then(()=>{
  routeNavigator.ready=false;routeNavigator.build();
  const path=routeNavigator.route(from,to);
  if(!path){toast('No connected route in the currently imported road tiles.');return;}
  if(!taxi.start(path)){toast('Could not start road route');return;}
  if(routeVisual){scene.remove(routeVisual);routeVisual.geometry.dispose();routeVisual.material.dispose();}
  const lineGeometry=new THREE.BufferGeometry().setFromPoints(path.map(p=>new THREE.Vector3(p.x,.45,p.z)));
  routeVisual=new THREE.Line(lineGeometry,new THREE.LineBasicMaterial({color:0x63dff5,transparent:true,opacity:.9}));scene.add(routeVisual);
  orbit.enabled=false;mode='drive';setModeUI();toast('Taxi route ready · hold W to move, S to brake');
 });
}
function createTrain(){
 const railways=world.roadEdges.filter(r=>r.properties?._category==='rail'||r.properties?.railway);
 if(!railways.length){toast('Rail geometry has not been loaded in this area yet');return;}
 const path=railways[0].points;if(path.length<2)return;
 const group=new THREE.Group(),body=new THREE.MeshStandardMaterial({color:0xd6dfd9,roughness:.5}),windows=new THREE.MeshStandardMaterial({color:0x244a59,roughness:.3,metalness:.25});
 for(let i=0;i<3;i++){const car=new THREE.Mesh(new THREE.BoxGeometry(3.1,3.5,13),body);car.position.set(0,2,-i*13);group.add(car);const win=new THREE.Mesh(new THREE.BoxGeometry(3.15,.9,11),windows);win.position.set(0,2.5,-i*13);group.add(win);}
 scene.add(group);train={group,path,t:0};mode='transit';orbit.enabled=false;camera.position.set(path[0].x+45,32,path[0].z+75);camera.lookAt(path[0].x,2,path[0].z);setModeUI();toast('Transit preview · illustrative train on mapped rail alignment');
}
function changeMode(next){
 if(mode==='walk'&&next!=='walk'&&walker)walker.exit();
 if(mode==='drive'&&taxi)taxi.active=false;
 if(next==='walk'){enterWalk();return;}if(next==='drive'){mode='drive';orbit.enabled=true;setModeUI();toast('Select your virtual taxi route');return;}if(next==='transit'){createTrain();return;}
 mode='city';orbit.enabled=true;setModeUI();
}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>changeMode(b.dataset.mode)));
$('search').addEventListener('input',e=>renderPOIs(e.target.value));
$('walkButton').addEventListener('click',enterWalk);$('exitWalk').addEventListener('click',exitWalk);
$('reset').addEventListener('click',()=>{if(mode==='walk')exitWalk();mode='city';orbit.enabled=true;focusWorld(poiSpawn);setModeUI();});
$('zoomIn').addEventListener('click',()=>camera.position.lerp(orbit.target,.16));$('zoomOut').addEventListener('click',()=>camera.position.lerp(orbit.target,-.18));
$('topView').addEventListener('click',()=>{if(mode==='walk')exitWalk();orbit.enabled=true;const t=orbit.target.clone();camera.position.set(t.x,Math.max(3500,camera.position.distanceTo(t)),t.z+.5);orbit.update();mode='city';setModeUI();});
$('lightCycle').addEventListener('click',()=>setLighting(lighting==='DAY'?'SUNSET':lighting==='SUNSET'?'NIGHT':'DAY'));
$('weatherCycle').addEventListener('click',()=>setWeather(weather==='CLEAR'?'RAIN':'CLEAR'));
$('placesTab').addEventListener('click',()=>{$('placeList').classList.remove('hidden');$('resultCount').parentElement.classList.remove('hidden');$('layerPanel').classList.add('hidden');$('placesTab').classList.add('active');$('layersTab').classList.remove('active');});
$('layersTab').addEventListener('click',()=>{$('placeList').classList.add('hidden');$('resultCount').parentElement.classList.add('hidden');$('layerPanel').classList.remove('hidden');$('placesTab').classList.remove('active');$('layersTab').classList.add('active');});
document.querySelectorAll('[data-layer]').forEach(input=>input.addEventListener('change',e=>{const name=e.target.dataset.layer;layers[name]=e.target.checked;world.setLayers(layers);if(world.tileIndex)world.loadAround(orbit.target.x,orbit.target.z,2);}));
$('helpButton').addEventListener('click',()=>$('helpPanel').classList.toggle('hidden'));
$('closeDetail').addEventListener('click',()=>$('detail').classList.add('hidden'));
$('startTaxi').addEventListener('click',makeTaxiMode);
$('exitDrive').addEventListener('click',()=>{if(taxi)taxi.active=false;if(routeVisual){scene.remove(routeVisual);routeVisual.geometry.dispose();routeVisual.material.dispose();routeVisual=null;}mode='city';orbit.enabled=true;setModeUI();});
renderer.domElement.addEventListener('click',e=>{
 if(mode!=='city')return;
 const rect=renderer.domElement.getBoundingClientRect(),pointer=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),ray=new THREE.Raycaster();
 ray.setFromCamera(pointer,camera);const poi=world.pick(ray);if(poi)return;
 const hit=ray.intersectObjects(world.root.children,true).find(h=>h.object.userData.buildingTile);
 if(hit){const b=world.nearestBuilding(hit.point.x,hit.point.z);if(b)setDetail({name:b.properties.name||b.properties.building||'Building',category:'Building footprint',district:'Mumbai',description:'This building is extruded from an OpenStreetMap footprint. Displayed height confidence: '+b.confidence+'.',confidence:b.confidence,properties:b.properties});}
});
walker=new FirstPersonController(camera,renderer.domElement,world,active=>{if(!active&&mode==='walk'){orbit.enabled=true;mode='city';setModeUI();}});
function updateMiniMap(){
 const canvas=$('miniMap'),ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#0b2333';ctx.fillRect(0,0,w,h);
 ctx.strokeStyle='rgba(103,198,216,.28)';ctx.lineWidth=1;for(let x=0;x<w;x+=22){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}for(let y=0;y<h;y+=22){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
 const b={west:72.70,east:73.08,south:18.86,north:19.36};
 for(const p of world.poi){const x=(p.lon-b.west)/(b.east-b.west)*w,y=(b.north-p.lat)/(b.north-b.south)*h;ctx.fillStyle=p.category==='Monument'?'#8ce7f4':'#77a6b6';ctx.beginPath();ctx.arc(x,y,2.5,0,Math.PI*2);ctx.fill();}
 const here=mode==='walk'?unproject(camera.position.x,camera.position.z):unproject(orbit.target.x,orbit.target.z);
 const x=(here.lon-b.west)/(b.east-b.west)*w,y=(b.north-here.lat)/(b.north-b.south)*h;
 ctx.fillStyle='#fff';ctx.shadowBlur=9;ctx.shadowColor='#76e5ff';ctx.beginPath();ctx.arc(x,y,4.2,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
}
async function boot(){
 $('loading').classList.remove('hidden');
 await world.init();
 renderPOIs();
 for(const p of world.poi){
  const o=document.createElement('option');o.value=p.id;o.textContent=p.name;$('destination').appendChild(o);
  const a=document.createElement('option');a.value=p.id;a.textContent=p.name;$('origin').appendChild(a);
 }
 $('origin').value='marine';$('destination').value='gateway';
 $('dataBadge').textContent=world.dataState==='osm-imported'?'LOCAL GIS · STREAMING':'CITY GUIDE · STREAMING GIS';
 updateMiniMap();
 // Reveal the first usable scene immediately. OSM and detailed landmarks continue
 // building behind the interface, instead of holding the visitor at a loading screen.
 await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
 $('loading').classList.add('hidden');
 if(world.tileIndex){
  world.loadAround(poiSpawn.x,poiSpawn.z,1).catch(err=>toast('Map streaming issue: '+err.message));
 }else{
  world.startBackgroundPreview();
 }
}
boot().catch(err=>{
 $('loading').classList.add('hidden');
 toast('City startup issue: '+err.message);
});

function animate(){
 requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);frame++;
 if(mode==='walk'&&walker)walker.update(dt);
 if(mode==='drive'&&taxi&&taxi.active){
  taxi.update(dt,driveKeys);const p=taxi.group.position,behind=new THREE.Vector3(Math.sin(taxi.group.rotation.y)*-15,8,Math.cos(taxi.group.rotation.y)*-15);
  camera.position.lerp(p.clone().add(behind),Math.min(1,dt*2.5));camera.lookAt(p.x,2,p.z);$('speed').textContent=Math.round(taxi.speed*3.6)+' KM/H';
 }
 if(mode==='transit'&&train){
  train.t=(train.t+dt*13)%Math.max(1,train.path.length-1);const i=Math.floor(train.t),t=train.t-i,a=train.path[i],b=train.path[Math.min(i+1,train.path.length-1)];
  train.group.position.set(THREE.MathUtils.lerp(a.x,b.x,t),.2,THREE.MathUtils.lerp(a.z,b.z));train.group.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);
  const follow=new THREE.Vector3(Math.sin(train.group.rotation.y)*-44,28,Math.cos(train.group.rotation.y)*-65);camera.position.lerp(train.group.position.clone().add(follow),Math.min(1,dt*1.8));camera.lookAt(train.group.position.x,2,train.group.position.z);
 }
 if(rain){const a=rain.geometry.attributes.position;for(let i=0;i<a.count;i++){a.array[i*3+1]-=dt*450;if(a.array[i*3+1]<0)a.array[i*3+1]=900;}a.needsUpdate=true;rain.position.set(camera.position.x,0,camera.position.z);}
 orbit.update();
 if(frame%35===0)updateMiniMap();
 if(frame%120===0){const anchor=mode==='city'?orbit.target:mode==='walk'?camera.position:mode==='drive'&&taxi?taxi.group.position:mode==='transit'&&train?train.group.position:null;if(anchor)world.loadAround(anchor.x,anchor.z,1);if(world.dataState==='live-south-mumbai')$('dataBadge').textContent='LIVE OSM PREVIEW';}
 renderer.render(scene,camera);
}
animate();
window.addEventListener('keydown',e=>{if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown'].includes(e.code))driveKeys.add(e.code);});
window.addEventListener('keyup',e=>driveKeys.delete(e.code));
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
window.addEventListener('beforeunload',()=>{walker?.dispose();taxi?.dispose();world?.dispose();renderer.dispose();});
