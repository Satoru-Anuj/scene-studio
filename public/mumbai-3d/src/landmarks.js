import * as THREE from 'three';

const materials = {
  limestone: new THREE.MeshStandardMaterial({color:0xc7b99d,roughness:.86}),
  pale: new THREE.MeshStandardMaterial({color:0xe0d7c5,roughness:.82}),
  sandstone: new THREE.MeshStandardMaterial({color:0xa88969,roughness:.92}),
  red: new THREE.MeshStandardMaterial({color:0x964b3b,roughness:.78}),
  roof: new THREE.MeshStandardMaterial({color:0x40515a,roughness:.65}),
  glass: new THREE.MeshStandardMaterial({color:0x507b8b,roughness:.26,metalness:.42}),
  darkGlass: new THREE.MeshStandardMaterial({color:0x203d4e,roughness:.22,metalness:.48}),
  gold: new THREE.MeshStandardMaterial({color:0xcba14d,roughness:.34,metalness:.65}),
  white: new THREE.MeshStandardMaterial({color:0xe8e4d7,roughness:.72}),
  green: new THREE.MeshStandardMaterial({color:0x47734e,roughness:.98}),
  track: new THREE.MeshStandardMaterial({color:0x9a795c,roughness:.95}),
  metal: new THREE.MeshStandardMaterial({color:0x65777d,roughness:.56,metalness:.58}),
  airport: new THREE.MeshStandardMaterial({color:0xb9c6c1,roughness:.38,metalness:.22})
};
function box(parent,x,y,z,w,h,d,material,rot=0){
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.rotation.y=rot;m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
function cylinder(parent,x,y,z,rt,rb,h,material,segments=16){
  const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,segments),material);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;
}
function cone(parent,x,y,z,r,h,material,n=12){
  const m=new THREE.Mesh(new THREE.ConeGeometry(r,h,n),material);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;
}
function dome(parent,x,y,z,r,h,material){
  const m=new THREE.Mesh(new THREE.SphereGeometry(r,24,14,0,Math.PI*2,0,Math.PI/2),material);m.scale.y=h/r;m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;
}
function addGateway(root){
  const shape=new THREE.Shape();shape.moveTo(-13,0);shape.lineTo(13,0);shape.lineTo(13,18);shape.quadraticCurveTo(13,26,0,27);shape.quadraticCurveTo(-13,26,-13,18);shape.closePath();
  const hole=new THREE.Path();hole.moveTo(-6.2,0);hole.lineTo(6.2,0);hole.lineTo(6.2,16);hole.quadraticCurveTo(6.2,21.5,0,22);hole.quadraticCurveTo(-6.2,21.5,-6.2,16);hole.closePath();shape.holes.push(hole);
  const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:10,bevelEnabled:true,bevelSegments:2,bevelSize:.4,bevelThickness:.35}),materials.sandstone);
  mesh.position.set(0,0,-5);mesh.castShadow=true;root.add(mesh);
  box(root,-13,18,0,3,5,11,materials.limestone);box(root,13,18,0,3,5,11,materials.limestone);
  cylinder(root,-13,24,0,1.5,2,5,materials.sandstone);cylinder(root,13,24,0,1.5,2,5,materials.sandstone);
  cone(root,-13,28,0,2.0,4,materials.roof);cone(root,13,28,0,2.0,4,materials.roof);
  box(root,0,27.5,0,28,1.5,11,materials.pale);
}
function addTaj(root){
  box(root,0,13,0,102,26,76,materials.pale);
  box(root,0,29,0,86,8,66,materials.red);
  box(root,-38,19,0,18,39,68,materials.pale);box(root,38,19,0,18,39,68,materials.pale);
  box(root,0,26,0,36,11,40,materials.red);
  dome(root,0,43,0,17,16,materials.red);cylinder(root,0,45,0,17,17,3,materials.red);
  cylinder(root,0,59,0,.9,.9,7,materials.gold,10);
  for(const x of[-39,39]){dome(root,x,38,-22,6,6,materials.red);cylinder(root,x,41,-22,.55,.7,4,materials.gold,10);cone(root,x,45,-22,1,3,materials.gold,8);}
  for(let x=-44;x<=44;x+=8){box(root,x,15,-38,2.0,17,.8,materials.darkGlass);box(root,x,15,38,2.0,17,.8,materials.darkGlass);}
}
function addCst(root){
  box(root,0,14,0,172,28,64,materials.sandstone);
  box(root,0,27,-2,154,9,55,materials.pale);
  box(root,0,32,0,94,11,48,materials.sandstone);
  for(let i=0;i<13;i++){
    const x=-77+i*12.8;
    box(root,x,30,-31,2.3,12,2.2,materials.pale);
    cone(root,x,37,-31,2.0,5,materials.roof,4);
  }
  cylinder(root,0,47,0,12,14,10,materials.sandstone,24);
  dome(root,0,55,0,12,11,materials.sandstone);
  cone(root,0,68,0,6,16,materials.roof,12);
  cylinder(root,0,78,0,.75,.85,7,materials.gold,10);
  for(const x of[-65,65]){
    box(root,x,41,0,10,54,14,materials.pale);
    dome(root,x,68,0,6,6,materials.sandstone);
    cone(root,x,77,0,2.8,13,materials.roof,10);
  }
  for(let x=-80;x<=80;x+=8){box(root,x,13,-33,2.5,15,.8,materials.darkGlass);box(root,x,13,33,2.5,15,.8,materials.darkGlass);}
}
function addRajabai(root){
  box(root,0,5,0,19,10,19,materials.sandstone);
  for(let level=0;level<6;level++){
    const y=12+level*10,w=16-level*1.35;
    box(root,0,y,0,w,9.2,w,level%2?materials.pale:materials.sandstone);
    for(const z of[-w/2-.08,w/2+.08])box(root,0,y,z,w*.65,4,.18,materials.darkGlass);
    if(level===3){for(const x of[-w/2-.08,w/2+.08])box(root,x,y,0,.18,4,w*.65,materials.darkGlass);}
  }
  box(root,0,76,0,8,10,8,materials.pale);
  dome(root,0,83,0,4.8,5,materials.sandstone);
  cone(root,0,91,0,3.8,9,materials.roof,8);
  cylinder(root,0,98,0,.25,.25,6,materials.gold,8);
}
function addHaji(root){
  box(root,0,6,0,37,12,28,materials.white);
  box(root,0,12,0,31,3,23,materials.pale);
  dome(root,0,14,0,7.5,7.5,materials.white);
  for(const x of[-13,13]){cylinder(root,x,13,0,1.25,1.7,22,materials.white);cone(root,x,26,0,2.1,6,materials.gold,8);}
  box(root,-68,1,0,104,1.2,5.5,materials.pale);
  for(let i=0;i<12;i++)cylinder(root,-114+i*8,2,0,.7,.8,2,materials.metal,8);
}
function addAntilia(root){
  const tiers=[{y:13,h:26,w:47,d:40},{y:44,h:30,w:40,d:36},{y:78,h:36,w:42,d:34},{y:117,h:34,w:36,d:31},{y:153,h:27,w:31,d:28}];
  for(const t of tiers){box(root,0,t.y,0,t.w,t.h,t.d,materials.glass);box(root,0,t.y+t.h/2,0,t.w+1,.8,t.d+1,materials.pale);}
  for(let y=3;y<170;y+=7)box(root,0,y,-20.5,42,.25,.35,materials.gold);
  box(root,0,174,0,19,5,20,materials.pale);
}
function addSiddhivinayak(root){
  box(root,0,8,0,56,16,47,materials.sandstone);
  box(root,0,16,0,43,4,37,materials.gold);
  for(const x of[-17,17])box(root,x,10,24,4,20,4,materials.pale);
  for(let i=0;i<4;i++){const r=10-i*1.8,y=23+i*6; cylinder(root,0,y,0,r*.66,r,7,materials.gold,12);}
  cone(root,0,49,0,5,12,materials.gold,12);
  cylinder(root,0,56,0,.45,.6,7,materials.gold,10);
  box(root,-12,7,24,.8,11,.8,materials.red);box(root,12,7,24,.8,11,.8,materials.red);
}
function addRacecourse(root){
  const infield=new THREE.Mesh(new THREE.CircleGeometry(1,72),materials.green);
  infield.rotation.x=-Math.PI/2;infield.scale.set(355,215,1);infield.position.y=.1;root.add(infield);
  const track=new THREE.Mesh(new THREE.TorusGeometry(260,14,12,120),materials.track);
  track.rotation.x=Math.PI/2;track.scale.set(1.3,.82,1);track.position.y=.25;track.castShadow=true;root.add(track);
  const rail=new THREE.Mesh(new THREE.TorusGeometry(260,1.2,6,120),materials.white);
  rail.rotation.x=Math.PI/2;rail.scale.set(1.3,.82,1);rail.position.y=1.8;root.add(rail);
}
function addBandraFort(root){
  box(root,0,5,0,72,10,56,materials.sandstone);
  for(const x of[-30,30])for(const z of[-22,22]){
    cylinder(root,x,9,z,7,7,9,materials.sandstone,12);
    box(root,x,15,z,13,2,13,materials.pale);
  }
  for(let x=-30;x<=30;x+=10)box(root,x,10,-28,4,6,4,materials.pale);
}
function addJio(root){
  box(root,0,9,0,140,18,90,materials.pale);
  box(root,0,18,0,122,2,75,materials.gold);
  for(const x of[-45,-15,15,45]){box(root,x,12,0,16,13,65,materials.glass);box(root,x,19,0,18,1,68,materials.pale);}
  for(const z of[-30,30])box(root,0,11,z,100,12,2,materials.glass);
}
function addBKC(root){
  for(let i=0;i<8;i++){
    const x=(i%4)*42-63,z=Math.floor(i/4)*48-24,h=65+(i%5)*24,w=25+(i%3)*4;
    box(root,x,h/2,z,w,h,w*.72,materials.glass);
    for(let y=5;y<h;y+=5)box(root,x,y,z-w*.37,w*.88,.45,.5,materials.gold);
  }
}
function addAirport(root){
  box(root,0,8,0,340,16,120,materials.airport);
  box(root,0,18,0,305,5,92,materials.glass);
  const roof=new THREE.Mesh(new THREE.SphereGeometry(1,40,20),materials.pale);
  roof.scale.set(145,12,50);roof.position.set(0,25,0);root.add(roof);
  for(let x=-130;x<=130;x+=25){cylinder(root,x,8,-52,.7,.8,16,materials.metal,8);cylinder(root,x,8,52,.7,.8,16,materials.metal,8);}
}
function addBridgeModel(root){
  // Short inspection model of the bridge section. The actual road alignment is loaded from OSM separately.
  const deck=box(root,0,12,0,480,1.4,18,materials.metal);
  for(const x of[-170,170]){
    box(root,x,66,0,5,110,5,materials.pale);
    box(root,x,122,0,28,4,5,materials.pale);
    for(let i=0;i<11;i++){
      const endX=x+(i-5)*28;
      const cable=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x,120,0),new THREE.Vector3(endX,13,0)]);
      root.add(new THREE.Line(cable,new THREE.LineBasicMaterial({color:0xc3bba8})));
    }
  }
}
const BUILDERS={
  gateway:addGateway,taj:addTaj,cst:addCst,rajabai:addRajabai,hajiali:addHaji,
  antilia:addAntilia,siddhi:addSiddhivinayak,racecourse:addRacecourse,
  bandrafort:addBandraFort,jio:addJio,bkc:addBKC,airport:addAirport,sealnk:addBridgeModel
};
export function createLandmarkModel(id){
  const build=BUILDERS[id];if(!build)return null;
  const root=new THREE.Group();root.name='Landmark model '+id;build(root);root.userData.landmarkId=id;
  return root;
}
