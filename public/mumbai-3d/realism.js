import * as THREE from 'three';
// Mumbai 3D — realism pass: textured urban blocks, coastal detailing and moving city life.
const rng=(s=>()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;})(7132026);
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const M=(c,r=.82,metal=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:metal});
function line(parent,pts,r,material,n=64){const c=new THREE.CatmullRomCurve3(pts.map(p=>V(p[0],p[1],p[2])));const o=new THREE.Mesh(new THREE.TubeGeometry(c,n,r,6,false),material);parent.add(o);return c;}
function block(parent,x,y,z,w,h,d,material,rot=0){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);o.position.set(x,y,z);o.rotation.y=rot;o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
function cyl(parent,x,y,z,rt,rb,h,material,n=12){const o=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,n),material);o.position.set(x,y,z);o.castShadow=true;parent.add(o);return o;}
function facade(style){
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;const c=canvas.getContext('2d');
 const pal=[['#9c9b8c','#c7bca6'],['#907e6d','#c6ae91'],['#607b88','#a8bdc3'],['#b2a896','#ded2bc'],['#526b78','#9ab3bd'],['#987a60','#c6a98a']][style];
 c.fillStyle=pal[0];c.fillRect(0,0,256,256);
 for(let i=0;i<700;i++){c.fillStyle=rng()>.5?'rgba(255,255,255,.035)':'rgba(0,0,0,.035)';c.fillRect(rng()*256,rng()*256,1+rng()*3,1+rng()*2);}
 const cols=7,rows=9,cw=34,ch=27;
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const wx=8+x*cw+4,wy=7+y*ch+4,ww=cw-8,wh=ch-8;
  c.fillStyle='#243e4b';c.fillRect(wx-2,wy-2,ww+4,wh+4);
  c.fillStyle=rng()>.78?'#c6ae83':(rng()>.5?'#70919e':'#446579');c.fillRect(wx,wy,ww,wh);
  c.fillStyle='rgba(230,239,232,.32)';c.fillRect(wx+2,wy+2,ww-4,2);
  if(style===0||style===1||style===3){c.fillStyle='rgba(218,209,188,.8)';c.fillRect(wx-2,wy+wh,ww+4,2);}
 }
 if(style===2||style===4){c.fillStyle='rgba(240,250,252,.16)';for(let x=0;x<256;x+=32)c.fillRect(x,0,2,256);}
 if(style===3){c.fillStyle='rgba(70,48,36,.27)';for(let y=0;y<256;y+=28)c.fillRect(0,y,256,2);}
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
 const em=document.createElement('canvas');em.width=256;em.height=256;const e=em.getContext('2d');e.fillStyle='#000';e.fillRect(0,0,256,256);
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(rng()>.55){e.fillStyle=rng()>.5?'#aa936b':'#607b84';e.fillRect(12+x*cw,11+y*ch,cw-12,ch-12);}
 return new THREE.MeshStandardMaterial({map,emissive:0xffd59a,emissiveMap:new THREE.CanvasTexture(em),emissiveIntensity:.24,roughness:style===2||style===4?.38:.88,metalness:style===2||style===4?.25:.03});
}
function addBuildings(e){
 for(const o of e.buildingsGroup.children)o.visible=false;
 const root=new THREE.Group();root.name='Mumbai detailed urban fabric';e.buildingsGroup.add(root);
 const ds=[
 ['Colaba',.1,9.2,'heritage',38],['Fort',1.55,7.1,'heritage',54],['Churchgate',.1,5.8,'heritage',52],['Marine Drive',-.5,4.1,'heritage',46],['Nariman Point',1.2,8.4,'tower',24],['Cuffe Parade',-1.15,10.3,'res',40],['Malabar Hill',-2.15,4.2,'res',40],['Girgaon',-.35,2.5,'res',54],['Byculla',1.25,.7,'res',48],
 ['Lower Parel',1.55,-.5,'tower',56],['Worli',-.9,-.6,'tower',40],['Dadar',.2,-3,'res',62],['Parel',2.1,-2.1,'mixed',48],['Mahalaxmi',.25,.45,'mixed',42],['Prabhadevi',-.3,-1.6,'res',46],['Lalbaug',1.75,-1.35,'res',50],
 ['Bandra',-.8,-6,'tower',56],['Khar',-.75,-7.75,'res',44],['Santacruz',0,-9.4,'res',52],['Vile Parle',.7,-11.1,'res',50],['Andheri',.3,-13.2,'mixed',68],['Jogeshwari',-.25,-15,'res',48],['Goregaon',.45,-17.1,'mixed',62],['Malad',0,-19.1,'res',52],['Kandivali',.15,-21.3,'res',50],['Borivali',.2,-24.2,'res',54],
 ['Sion',3.55,-3.2,'res',44],['Kurla',4.65,-7,'mixed',56],['Chembur',7.1,-7.35,'res',48],['Ghatkopar',5.85,-9.5,'res',56],['Powai',9.15,-13.3,'tower',48],['Vikhroli',7.15,-15.8,'mixed',48],['Mulund',11,-19.3,'res',50],['Mankhurd',8.45,-5.7,'industrial',28],['Govandi',7.25,-6.4,'res',40]
 ];
 const poly=[[-1.2,12.2],[1.4,11.2],[3.5,8.7],[4.2,6],[3.5,3],[4.2,.2],[5,-3.8],[7.7,-7.6],[11.2,-12.5],[14.1,-17.5],[14.3,-22.1],[10.5,-26],[4,-28],[-2.8,-27.2],[-5.1,-23],[-5,-18.2],[-4.2,-13.1],[-4,-8.2],[-4.4,-4.2],[-3.5,.5],[-2.8,5.4]];
 function inside(x,z){let ok=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(((a[1]>z)!==(b[1]>z))&&(x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1]+1e-9)+a[0]))ok=!ok;}return ok;}
 const materials=Array.from({length:6},(_,i)=>facade(i)),buckets=materials.map(()=>[]),roofs=[],balcs=[];
 for(const [name,cx,cz,kind,count] of ds){let made=0,tries=0;while(made<count&&tries<count*10){tries++;
  const x=cx+(Math.floor(rng()*11)-5)*.36+(rng()-.5)*.13,z=cz+(Math.floor(rng()*9)-4)*.34+(rng()-.5)*.13;if(!inside(x,z))continue;
  const style=kind==='tower'?(rng()>.25?4:2):kind==='heritage'?(rng()>.4?1:3):kind==='industrial'?5:rng()>.75?2:rng()>.55?0:1;
  const w=.22+rng()*.30,d=.22+rng()*.29;let h=kind==='tower'?1.7+rng()*2.8:kind==='heritage'?.5+rng()*.85:kind==='industrial'?.35+rng()*.7:kind==='mixed'?.65+rng()*1.65:.5+rng()*1.3;
  const rot=Math.round(rng()*3)*Math.PI/2+(rng()-.5)*.05;
  buckets[style].push({x,z,w,d,h,rot,district:name,zone:cz>1?'South & Central Mumbai':cz>-5?'Central Mumbai':'Suburbs & Harbour',kind});made++;
  if(style===0||style===1||style===3){const floors=Math.max(2,Math.floor(h/.18));for(let f=1;f<floors;f++)if(rng()>.24)balcs.push({x,z,y:.06+f*.18,w:w*.92,d,rot});}
  if(rng()>.53)roofs.push({x,z,y:.06+h,w,d,rot});
 }}
 for(let s=0;s<6;s++){const a=buckets[s],mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),materials[s],a.length),dmy=new THREE.Object3D();mesh.name='Mumbai instanced '+s;mesh.castShadow=true;mesh.receiveShadow=true;for(let i=0;i<a.length;i++){const b=a[i];dmy.position.set(b.x,.06+b.h/2,b.z);dmy.scale.set(b.w,b.h,b.d);dmy.rotation.y=b.rot;dmy.updateMatrix();mesh.setMatrixAt(i,dmy.matrix);mesh.setColorAt(i,s===4?new THREE.Color().setHSL(.53,.12,.72+rng()*.13):new THREE.Color().setHSL(.1+rng()*.07,.10,.51+rng()*.15));}mesh.instanceMatrix.needsUpdate=true;mesh.userData.metadata=a;root.add(mesh);}
 const bal=new THREE.InstancedMesh(new THREE.BoxGeometry(1,.025,.075),M(0xc5bba9,.8),balcs.length),dmy=new THREE.Object3D();for(let i=0;i<balcs.length;i++){const b=balcs[i];dmy.position.set(b.x+Math.sin(b.rot)*b.d*.53,b.y,b.z+Math.cos(b.rot)*b.d*.53);dmy.scale.set(b.w,1,1);dmy.rotation.y=b.rot;dmy.updateMatrix();bal.setMatrixAt(i,dmy.matrix);}bal.instanceMatrix.needsUpdate=true;root.add(bal);
 const tanks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.05,.06,.13,8),M(0x4d6266,.8),roofs.length);for(let i=0;i<roofs.length;i++){const b=roofs[i];dmy.position.set(b.x+(rng()-.5)*b.w*.4,b.y+.08,b.z+(rng()-.5)*b.d*.4);dmy.scale.set(1+rng()*.6,1,1+rng()*.6);dmy.updateMatrix();tanks.setMatrixAt(i,dmy.matrix);}tanks.instanceMatrix.needsUpdate=true;root.add(tanks);
 e.realisticMaterials=materials;e.buildingCount=buckets.reduce((n,b)=>n+b.length,0);e.realisticBuildingCount=e.buildingCount;
}
function addStreetsAndCoast(e){
 const g=new THREE.Group();g.name='Mumbai streets and waterfront details';e.railGroup.add(g);
 const road=M(0x303a3e,.97),side=M(0x8e9289,.96),paint=new THREE.MeshBasicMaterial({color:0xd1c9ab}),stone=M(0xaaa18f,.92),steel=M(0x53656d,.65,.45);
 const districts=[[-.2,8.4,2.1,2.1],[-.8,4.2,2.3,2.1],[1.3,1.2,2.4,2.0],[1.7,-1.4,2.7,2.1],[.1,-3.1,2.2,2.2],[-.5,-6.7,2.5,2.1],[.2,-10.4,2.5,2.4],[.2,-14.4,2.6,2.6],[.4,-19,2.8,2.8],[.4,-23.2,2.7,2.6],[4.8,-7.4,3.1,2.6],[7.1,-10,3,3],[9.5,-16.2,3.1,3]];
 for(const [cx,cz,w,d] of districts){for(let i=-2;i<=2;i++){const x=cx+i*w/5;block(g,x,.085,cz,.085,.025,d,road);block(g,x-.06,.1,cz,.018,.02,d*.95,side);const z=cz+i*d/5;block(g,cx,.085,z,w,.025,.085,road);block(g,cx,.1,z-.06,w*.95,.02,.018,side);}for(let k=0;k<4;k++)block(g,cx-w*.4+k*w*.27,.105,cz,.13,.008,.018,paint);}
 const marine=[[-.05,.18,7.7],[-.95,.18,7],[-1.75,.18,5.9],[-2.2,.18,4.5],[-2.25,.18,3.1],[-1.8,.18,1.85]];
 line(g,marine,.15,road,100);line(g,marine.map(p=>[p[0]-.19,.15,p[2]-.06]),.09,stone,100);line(g,marine.map(p=>[p[0]-.38,.11,p[2]-.16]),.1,side,100);
 const tet=M(0x59676b,.98);for(let i=0;i<60;i++){const p=marine[Math.floor(rng()*marine.length)],m=new THREE.Mesh(new THREE.IcosahedronGeometry(.09+rng()*.06,0),tet);m.position.set(p[0]-.48+(rng()-.5)*.30,.045,p[2]-.20+(rng()-.5)*.30);m.rotation.set(rng(),rng(),rng());m.scale.y=.72;g.add(m);}
 const coastal=[[-3.65,.13,-4.4],[-3.9,.13,-7.4],[-3.7,.13,-10.1],[-3.15,.13,-12.7],[-2.9,.13,-15.6],[-2.8,.13,-18.8],[-2.2,.13,-22.5],[-.2,.13,-26.1]];line(g,coastal,.105,road,120);line(g,coastal.map(p=>[p[0]+.13,.22,p[2]]),.02,stone,120);
 // Bandra–Worli Sea Link: paired pylons, cable fans, deck and piers.
 const bridge=new THREE.Group();bridge.name='Bandra Worli Sea Link';g.add(bridge);const deck=[[-4.1,.9,-6.2],[-3.7,.93,-5.2],[-3.3,.96,-4.2],[-2.9,.94,-3],[-2.55,.9,-1.7],[-2.2,.84,-.55]];
 line(bridge,deck,.18,M(0x43565f,.58,.4),120);line(bridge,deck.map(p=>[p[0],1.08,p[2]+.19]),.018,steel,120);line(bridge,deck.map(p=>[p[0],1.08,p[2]-.19]),.018,steel,120);
 const pylon=M(0xd6d8d1,.55,.2),cable=M(0xcac1a9,.45,.5);for(const i of[1,4]){const p=deck[i];block(bridge,p[0],1.0,p[2],.18,1.95,.2,pylon);block(bridge,p[0],2.0,p[2],.48,.12,.26,pylon);for(let k=0;k<7;k++){for(const j of[-1,1]){const q=deck[Math.max(0,Math.min(deck.length-1,i+j*(k+1)))];line(bridge,[[p[0],2.85,p[2]],[q[0],1.08,q[2]]],.009,cable,10);}}}
 for(let i=0;i<deck.length;i+=2)cyl(bridge,deck[i][0],.43,deck[i][2],.07,.09,.8,side,8);
 // Harbour piers, jetties and rail catenary poles.
 for(const [x,z,len] of [[2.8,9.6,1.7],[3.4,7.4,1.25],[5.4,-6,1.3],[8.2,-4.2,1.5]]){block(g,x,.1,z,len,.08,.22,stone);for(let j=0;j<Math.floor(len/.25);j++)cyl(g,x-len/2+j*.25,.19,z,.025,.025,.2,steel,6);}
 const gantry=M(0x61767a,.6,.5);for(const [x,a,b] of [[-.95,9,-24],[3.2,8,-20],[6.7,-2,-16]])for(let z=a;z>=b;z-=1.5){block(g,x,.7,z,.035,1.3,.04,gantry);block(g,x+.42,.7,z,.035,1.3,.04,gantry);block(g,x+.21,1.36,z,.48,.035,.035,gantry);}
}
function addLandmarks(e){
 const g=new THREE.Group();g.name='Mumbai landmark architectural detail';e.landmarksGroup.add(g);
 const limestone=M(0xd0c0a1,.85),white=M(0xe6e2d5,.75),red=M(0x984b3a,.72),gold=M(0xd3a64c,.35,.6),glass=M(0x568394,.28,.48),green=M(0x4d805d,.98);
 // Marine Drive's continuous Art Deco mid-rise skyline.
 const artGroup=new THREE.Group();g.add(artGroup);artGroup.userData.poi={name:'Marine Drive',x:-.5,z:4.1,zone:'South Mumbai',type:'Coastal boulevard',category:'Landmark',desc:'The sweeping Back Bay waterfront with its promenade, coastal road and Art Deco skyline.',fact:'The Queen’s Necklace • Back Bay'};
 const art=[[-.05,7.45],[-.55,7],[-1.12,6.45],[-1.68,5.75],[-2.05,4.95],[-2.18,4.05],[-2.12,3.15],[-1.77,2.15]];
 for(let i=0;i<art.length;i++){const [x,z]=art[i],h=.86+(i%3)*.05;block(artGroup,x,.08+h/2,z,.48,h,.3,limestone);for(let f=0;f<4;f++){block(artGroup,x,.23+f*.17,z-.16,.39,.017,.02,white);for(let k=-1;k<=1;k++)block(artGroup,x+k*.13,.28+f*.17,z-.18,.045,.085,.018,glass);}block(artGroup,x,.08+h,z,.53,.065,.34,white);if(i%2===0)cyl(artGroup,x,.08+h+.09,z,.11,.16,.16,limestone);}
 // Gateway arch in front of the original procedural proxy.
 const gw=new THREE.Group();gw.position.set(.2,.06,9);g.add(gw);gw.userData.poi={name:'Gateway of India',x:.2,z:9,zone:'South Mumbai',type:'Monument',category:'Landmark',desc:'The monumental waterfront arch at Apollo Bunder, overlooking Mumbai Harbour.',fact:'Waterfront landmark • Colaba'};const sh=new THREE.Shape();sh.moveTo(-.8,0);sh.lineTo(.8,0);sh.lineTo(.8,1.8);sh.quadraticCurveTo(.8,2.5,0,2.65);sh.quadraticCurveTo(-.8,2.5,-.8,1.8);sh.closePath();const hole=new THREE.Path();hole.moveTo(-.38,0);hole.lineTo(.38,0);hole.lineTo(.38,1.36);hole.quadraticCurveTo(.38,1.95,0,2.04);hole.quadraticCurveTo(-.38,1.95,-.38,1.36);hole.closePath();sh.holes.push(hole);const arch=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:.25,bevelEnabled:true,bevelSegments:2,bevelSize:.035,bevelThickness:.035}),limestone);arch.position.y=.1;gw.add(arch);
 for(const x of[-.8,.8]){block(gw,x,2.77,0,.34,.22,.34,white);const t=new THREE.Mesh(new THREE.ConeGeometry(.18,.38,8),limestone);t.position.set(x,3.0,0);gw.add(t);}
 // Taj's central red dome and corner cupolas.
 const taj=new THREE.Group();taj.position.set(.65,.05,8.25);g.add(taj);taj.userData.poi={name:'Taj Mahal Palace Hotel',x:.65,z:8.25,zone:'South Mumbai',type:'Heritage hotel',category:'Landmark',desc:'A landmark waterfront hotel beside the Gateway, recognised by its distinctive red dome and historic facade.',fact:'Waterfront heritage • Apollo Bunder'};const dome=new THREE.Mesh(new THREE.SphereGeometry(.47,24,14,0,Math.PI*2,0,Math.PI/2),red);dome.scale.y=.85;dome.position.y=2.42;taj.add(dome);cyl(taj,0,2.91,0,.035,.045,.35,gold,8);for(const x of[-.8,.8]){const d=new THREE.Mesh(new THREE.SphereGeometry(.18,16,10,0,Math.PI*2,0,Math.PI/2),red);d.position.set(x,1.8,0);taj.add(d);cyl(taj,x,2.05,0,.03,.04,.2,gold,8);}
 // CST's cupola, turrets and Gothic roofline.
 const cst=new THREE.Group();cst.position.set(1.9,.05,6);g.add(cst);cst.userData.poi={name:'Chhatrapati Shivaji Maharaj Terminus',x:1.9,z:6,zone:'South Mumbai',type:'Railway heritage',category:'Landmark',desc:'A monumental railway terminus with a richly layered Gothic roofline, cupola and turrets.',fact:'Historic rail hub • Fort'};block(cst,0,1.05,0,2.6,.26,1,limestone);for(let i=0;i<9;i++){const x=-1.15+i*.29;block(cst,x,1.36,-.44,.13,.48,.12,white);const t=new THREE.Mesh(new THREE.ConeGeometry(.12,.23,4),M(0x334955,.65));t.position.set(x,1.72,-.44);t.rotation.y=Math.PI/4;cst.add(t);}const cup=new THREE.Mesh(new THREE.SphereGeometry(.4,20,12),limestone);cup.position.y=2.04;cst.add(cup);const cap=new THREE.Mesh(new THREE.ConeGeometry(.22,.56,10),M(0x334955));cap.position.y=2.48;cst.add(cap);for(const x of[-.85,.85]){block(cst,x,1.85,0,.21,1.25,.25,white);const t=new THREE.Mesh(new THREE.ConeGeometry(.19,.4,8),M(0x334955));t.position.set(x,2.65,0);cst.add(t);}
 // Haji Ali's white dome and minarets.
 const haji=new THREE.Group();haji.position.set(-4,.04,1.2);g.add(haji);haji.userData.poi={name:'Haji Ali Dargah',x:-4,z:1.2,zone:'Central Mumbai',type:'Religious landmark',category:'Landmark',desc:'A white domed shrine complex on a small islet off the Worli coast, connected to shore by a causeway.',fact:'Tidal causeway • Worli coast'};block(haji,0,.38,0,1.35,.66,.95,white);const hd=new THREE.Mesh(new THREE.SphereGeometry(.36,20,12,0,Math.PI*2,0,Math.PI/2),white);hd.position.y=.72;haji.add(hd);for(const x of[-.55,.55]){cyl(haji,x,.85,0,.07,.1,.9,white);const sp=new THREE.Mesh(new THREE.ConeGeometry(.09,.27,8),gold);sp.position.set(x,1.44,0);haji.add(sp);}line(haji,[[-2,.08,.9],[-1.2,.08,.58],[-.55,.08,.23],[-.2,.08,.08]],.08,limestone,30);
 // Mahalaxmi Racecourse oval and infield.
 const race=new THREE.Group();race.position.set(.25,.07,.55);g.add(race);race.userData.poi={name:'Mahalaxmi Racecourse',x:.25,z:.55,zone:'Central Mumbai',type:'Open space',category:'Landmark',desc:'A large open racing ground with an oval track and green infield set within dense central Mumbai.',fact:'Large green open space • Mahalaxmi'};const oval=new THREE.Mesh(new THREE.TorusGeometry(1,.09,8,64),M(0x96795c));oval.rotation.x=Math.PI/2;oval.scale.set(1.6,.92,1);race.add(oval);const field=new THREE.Mesh(new THREE.CircleGeometry(1,48),green);field.rotation.x=-Math.PI/2;field.scale.set(1.55,.87,1);field.position.y=.01;race.add(field);
 // Bandra Fort battlements, airport terminal roof and runway.
 const fort=new THREE.Group();fort.position.set(-3.15,.06,-5.85);g.add(fort);fort.userData.poi={name:'Bandra Fort',x:-3.15,z:-5.85,zone:'Western Suburbs',type:'Historic fort',category:'Landmark',desc:'A small coastal fortification on the Bandra promontory, overlooking the bay and sea-link approach.',fact:'Coastal fort • Bandra'};block(fort,0,.42,0,1.65,.75,1,limestone);for(const x of[-.62,.62]){block(fort,x,.9,0,.42,.34,.48,white);const t=new THREE.Mesh(new THREE.ConeGeometry(.22,.3,4),limestone);t.position.set(x,1.22,0);fort.add(t);}
 const airport=new THREE.Group();airport.position.set(5,.05,-11.4);g.add(airport);airport.userData.poi={name:'Mumbai Airport Terminals',x:5,z:-11.4,zone:'Western Suburbs',type:'Aviation',category:'Landmark',desc:'An illustrative airport campus with terminal massing, apron areas and runway corridors.',fact:'Airport district • Santacruz–Andheri'};block(airport,0,.48,0,3.2,.84,1.45,white);block(airport,0,.98,0,2.75,.18,1.3,glass);for(let x=-1.25;x<=1.25;x+=.25)block(airport,x,1.08,0,.035,.08,1.25,gold);block(airport,0,.1,-2.2,1.1,.05,3.2,M(0x454d50,.96));for(let i=0;i<9;i++)block(airport,0,.132,-3.5+i*.32,.045,.008,.15,new THREE.MeshBasicMaterial({color:0xded8be}));
}

function addMumbaiGeography(e){
 const g=new THREE.Group();g.name='Mumbai natural geography';e.scene.add(g);
 const water=new THREE.MeshStandardMaterial({color:0x174d62,roughness:.22,metalness:.25});
 const bank=M(0x6a7770,.98),forest=M(0x315c45,.98),forest2=M(0x456e50,.98),trunk=M(0x655342,.98);
 const polygon=(coords,material,y=.035)=>{const sh=new THREE.Shape();sh.moveTo(coords[0][0],-coords[0][1]);for(let i=1;i<coords.length;i++)sh.lineTo(coords[i][0],-coords[i][1]);sh.closePath();const o=new THREE.Mesh(new THREE.ShapeGeometry(sh,24),material);o.rotation.x=-Math.PI/2;o.position.y=y;g.add(o);return o;};
 // Powai Lake and the Mithi river corridor are important blue-green breaks in the urban fabric.
 polygon([[7.65,-12.5],[8.0,-12.0],[8.75,-11.85],[9.6,-12.05],[10.15,-12.7],[10.2,-13.35],[9.7,-13.9],[8.8,-14.15],[8.0,-13.8],[7.55,-13.15]],water,.045);
 line(g,[[8.9,.055,-14.0],[7.8,.055,-12.4],[6.2,.055,-11.2],[5.3,.055,-9.7],[4.5,.055,-8.0],[3.0,.055,-6.1],[1.7,.055,-5.2],[-.6,.055,-5.0]],.12,water,120);
 line(g,[[8.9,.08,-14.0],[7.8,.08,-12.4],[6.2,.08,-11.2],[5.3,.08,-9.7],[4.5,.08,-8.0],[3.0,.08,-6.1],[1.7,.08,-5.2],[-.6,.08,-5.0]],.025,bank,120);
 // Thane Creek: a long tidal channel and mangrove fringe at the eastern edge.
 line(g,[[12.2,.025,-5.1],[13.0,.025,-8.3],[13.45,.025,-11.8],[13.2,.025,-15.6],[12.5,.025,-19.0],[11.5,.025,-22.0],[9.8,.025,-25.0]],.48,water,140);
 line(g,[[11.68,.045,-5.0],[12.45,.045,-8.3],[12.9,.045,-11.8],[12.65,.045,-15.6],[11.95,.045,-19.0],[10.98,.045,-22.0],[9.4,.045,-25.0]],.035,bank,140);
 line(g,[[12.72,.045,-5.1],[13.55,.045,-8.3],[13.95,.045,-11.8],[13.7,.045,-15.6],[13.05,.045,-19.0],[12.0,.045,-22.0],[10.2,.045,-25.0]],.035,bank,140);
 // Northern green belt and low hill masses suggest the Sanjay Gandhi National Park escarpment.
 const hillMat=[forest,forest2,M(0x3d694b,.99)];
 const hills=[[-2.2,-26.0,3.0,1.2,2.1], [1.0,-27.0,3.6,1.55,2.2],[4.5,-26.7,3.1,1.1,2.4],[7.7,-26.3,2.8,.95,2.0],[10.0,-24.6,2.2,.72,1.7]];
 hills.forEach((p,i)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(1,18,12),hillMat[i%3]);m.position.set(p[0],.28,p[1]);m.scale.set(p[2],p[3],p[4]);m.castShadow=true;g.add(m);});
 // Tree canopy and trunk instancing, concentrated in Aarey, parkland, avenues and mangrove edges.
 const treeSites=[[-1.7,3.6,34,1.6],[-.8,-2.7,24,1.1],[2.6,-16.3,72,2.0],[7.1,-13.6,24,1.4],[10.0,-22.4,32,1.9],[12.0,-12.2,52,1.2],[12.6,-18.5,46,1.35],[.7,-24.6,45,1.6]];
 const treePositions=[];
 for(const [cx,cz,n,r] of treeSites)for(let i=0;i<n;i++){const a=rng()*Math.PI*2,rr=Math.sqrt(rng())*r;treePositions.push([cx+Math.cos(a)*rr,cz+Math.sin(a)*rr]);}
 const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.025,.045,.32,6),trunk,treePositions.length);
 const crowns=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.20,1),new THREE.MeshStandardMaterial({color:0x497653,roughness:1}),treePositions.length);
 const d=new THREE.Object3D();treePositions.forEach((p,i)=>{const sc=.7+rng()*.8;d.position.set(p[0],.20*sc,p[1]);d.scale.set(sc,sc,sc);d.rotation.y=rng()*6.28;d.updateMatrix();trunks.setMatrixAt(i,d.matrix);d.position.y=.45*sc;d.scale.set(sc,.85*sc,sc);d.updateMatrix();crowns.setMatrixAt(i,d.matrix);});
 trunks.instanceMatrix.needsUpdate=true;crowns.instanceMatrix.needsUpdate=true;g.add(trunks,crowns);
 // Container yards and port cranes around the eastern docks.
 const port=new THREE.Group();port.name='Mumbai Port container terminal';e.scene.add(port);
 const containerM=[M(0x9c6046,.75),M(0x617b83,.75),M(0xb08d58,.75),M(0x456a70,.75)];
 for(let row=0;row<4;row++)for(let col=0;col<7;col++){const x=4.9+col*.33,z=-.6-row*.42;block(port,x,.18+(row%2)*.12,z,.29,.34+(row%2)*.22,.32,containerM[(row+col)%4]);}
 const crane=M(0x9b5540,.6,.35);for(let i=0;i<3;i++){const x=5.0+i*1.35,z=-2.5;block(port,x,.85,z,.07,1.65,.07,crane);block(port,x+.45,1.68,z,.95,.07,.07,crane);line(port,[[x+.82,1.66,z],[x+.82,.65,z]],.018,crane,8);block(port,x+.82,.60,z,.30,.08,.30,crane);}
 // Elevated metro-inspired viaduct on the Andheri–Ghatkopar cross-city axis.
 const metro=new THREE.Group();metro.name='Elevated metro corridor';e.scene.add(metro);
 const route=[[-1.0,.90,-13.0],[.5,.95,-12.7],[2.0,.98,-11.8],[3.3,.98,-10.7],[4.5,.96,-9.8],[5.85,.92,-9.5]];
 const metroCurve=new THREE.CatmullRomCurve3(route.map(p=>V(...p)));
 line(metro,route,.12,M(0x8a9794,.8),100);
 for(let i=0;i<=12;i++){const p=metroCurve.getPointAt(i/12);const col=M(0x8a938e,.9);block(metro,p.x,.47,p.z,.075,.85,.075,col);}
 const metroTrain=new THREE.Group();const trainBody=M(0xcbd6cf,.45,.25),trainGlass=M(0x274b5a,.25,.35);
 for(let i=0;i<3;i++){block(metroTrain,0,.20,-i*.42,.28,.30,.39,trainBody);block(metroTrain,0,.27,-i*.42-.01,.285,.12,.35,trainGlass);}
 metro.add(metroTrain);e.metroAnimation={group:metroTrain,curve:metroCurve,t:.12,speed:.021};
}

function addAtmosphereAndLife(e){
 // Subtle atmospheric sky gradient, sea sheen and maritime detail.
 const sky=new THREE.Mesh(new THREE.SphereGeometry(120,40,24),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{zenith:{value:new THREE.Color('#52758c')},horizon:{value:new THREE.Color('#c9c0ad')},sunset:{value:0},night:{value:0}},vertexShader:'varying vec3 vWorld; void main(){vec4 w=modelMatrix*vec4(position,1.0);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:'varying vec3 vWorld;uniform vec3 zenith;uniform vec3 horizon;uniform float sunset;uniform float night;void main(){float h=normalize(vWorld).y;float k=smoothstep(-.1,.72,h);vec3 col=mix(horizon,zenith,k);col=mix(col,vec3(.39,.25,.32),sunset*.72);col=mix(col,vec3(.012,.025,.06),night);float band=exp(-pow((h-.02)*17.0,2.0));col+=vec3(.12,.10,.075)*band*(1.0-night);gl_FragColor=vec4(col,1.0);}'}));sky.name='Mumbai sky atmosphere';sky.renderOrder=-1000;e.scene.add(sky);e.skyMaterial=sky.material;
 const sea=e.scene.children.find(o=>o.isMesh&&o.geometry&&o.geometry.type==='PlaneGeometry'&&o.geometry.parameters.width>100);if(sea){sea.material.roughness=.24;sea.material.metalness=.3;sea.material.color.set(0x16485b);}
 const water=new THREE.Group();water.name='Harbour boats';e.scene.add(water);e.boats=[];const hull=M(0x263d48,.5,.25),sail=M(0xe0d4ba,.8);
 for(let i=0;i<13;i++){const b=new THREE.Group();b.position.set(-7.2+rng()*2.2,0,7-rng()*12);b.rotation.y=rng()*6.28;water.add(b);const h=new THREE.Mesh(new THREE.ConeGeometry(.16,.9,4),hull);h.rotation.z=Math.PI/2;h.scale.set(.55,.75,.36);h.position.y=.04;b.add(h);block(b,0,.17,0,.34,.13,.26,M(0xd1bd9d));block(b,0,.39,0,.025,.42,.025,sail);b.userData.phase=rng()*6.28;e.boats.push(b);}
 // Moving cars along arterial routes, scaled to read as traffic at bird's-eye level.
 const traffic=new THREE.Group();traffic.name='Traffic';e.scene.add(traffic);e.traffic=[];
 const routes=[
 [[-.55,.15,8],[-.7,.15,5],[-.9,.15,2],[-.55,.15,-2],[-.5,.15,-6],[-.4,.15,-10]],
 [[2.8,.15,8],[2.8,.15,4],[3.4,.15,0],[4,.15,-4],[4.4,.15,-8],[5.3,.15,-12]],
 [[-.9,.15,-6],[-.7,.15,-9],[-.6,.15,-13],[-.4,.15,-17],[.1,.15,-21],[.5,.15,-25]],
 [[4.6,.15,-6],[5.5,.15,-8],[6.5,.15,-10],[7.4,.15,-13],[8.5,.15,-16],[9.5,.15,-20]]
 ];
 const carM=[M(0x819196,.4,.2),M(0xb6a88e,.4,.1),M(0x9c5140,.4,.1),M(0x38556a,.35,.3),M(0xd2c5aa,.4,.1)],glass=M(0x18384a,.2,.45),tyre=M(0x202326,.9);
 for(let i=0;i<24;i++){const c=new THREE.Group(),b=routes[i%4],curve=new THREE.CatmullRomCurve3(b.map(p=>V(...p)));block(c,0,.15,0,.23,.16,.43,carM[i%5]);block(c,0,.27,-.02,.18,.1,.21,glass);for(const x of[-.11,.11])for(const z of[-.13,.13]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,.03,8),tyre);w.rotation.z=Math.PI/2;w.position.set(x,.07,z);c.add(w);}traffic.add(c);e.traffic.push({car:c,curve,t:rng(),speed:.009+rng()*.009});}
 const pole=M(0x50646b,.55,.5),lamp=new THREE.MeshBasicMaterial({color:0xf5d59a});for(const [x,z] of[[-.05,7.7],[-.8,7],[-1.45,6],[-1.95,5],[-2.16,4],[-2.05,3],[-1.7,2]]){cyl(traffic,x,.46,z,.018,.025,.9,pole,6);block(traffic,x+.04,.93,z,.16,.035,.035,lamp);}
 e.realismTick=dt=>{const night=e.mode==='NIGHT'?1:0,sunset=e.mode==='SUNSET'?1:0;if(e.skyMaterial){const u=e.skyMaterial.uniforms;u.night.value+=(night-u.night.value)*Math.min(1,dt*1.7);u.sunset.value+=(sunset-u.sunset.value)*Math.min(1,dt*1.7);}for(const m of e.realisticMaterials||[])m.emissiveIntensity+=(night*.92+sunset*.12-m.emissiveIntensity)*Math.min(1,dt*1.5);for(const t of e.traffic){t.t=(t.t+dt*t.speed)%1;const p=t.curve.getPointAt(t.t),d=t.curve.getTangentAt(t.t);t.car.position.copy(p);t.car.rotation.y=Math.atan2(d.x,d.z);}for(const b of e.boats){b.position.x+=Math.sin(e.clock.elapsedTime*.32+b.userData.phase)*dt*.03;b.position.y=.02+Math.sin(e.clock.elapsedTime*1.8+b.userData.phase)*.018;b.rotation.z=Math.sin(e.clock.elapsedTime*1.3+b.userData.phase)*.018;}if(e.metroAnimation){const m=e.metroAnimation;m.t=(m.t+dt*m.speed)%1;const p=m.curve.getPointAt(m.t),d=m.curve.getTangentAt(m.t);m.group.position.copy(p);m.group.rotation.y=Math.atan2(d.x,d.z);}};
}
export function enhanceMumbai(engine){addBuildings(engine);addStreetsAndCoast(engine);addLandmarks(engine);addMumbaiGeography(engine);addAtmosphereAndLife(engine);engine.camera.position.set(27,29,38);engine.controls.target.set(1.5,0,-7.5);engine.controls.update();}
