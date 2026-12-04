import * as THREE from 'three';
import { project } from './geo.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const keyOf=(x,z)=>Math.round(x/8)+','+Math.round(z/8);

export class FirstPersonController {
  constructor(camera,dom,world,onState=()=>{}){
    this.camera=camera;this.dom=dom;this.world=world;this.onState=onState;
    this.active=false;this.pitch=0;this.yaw=0;this.velocity=new THREE.Vector3();this.keys=new Set();this.grounded=true;this.height=1.72;this.speed=4.0;this.jumpSpeed=5.5;
    this.onKeyDown=e=>{this.keys.add(e.code);if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)&&this.active)e.preventDefault();};
    this.onKeyUp=e=>this.keys.delete(e.code);
    this.onMouse=e=>{if(!this.active||document.pointerLockElement!==this.dom)return;this.yaw-=e.movementX*.0022;this.pitch=clamp(this.pitch-e.movementY*.0018,-1.35,1.35);};
    this.onLock=()=>{this.active=document.pointerLockElement===this.dom;this.onState(this.active);};
    window.addEventListener('keydown',this.onKeyDown);window.addEventListener('keyup',this.onKeyUp);
    document.addEventListener('mousemove',this.onMouse);document.addEventListener('pointerlockchange',this.onLock);
  }
  enter(position){
    this.camera.position.set(position.x,this.height,position.z);
    this.yaw=0;this.pitch=0;this.active=true;
    this.dom.requestPointerLock?.();
    this.onState(true);
  }
  exit(){
    this.active=false;this.keys.clear();
    if(document.pointerLockElement===this.dom)document.exitPointerLock();
    this.onState(false);
  }
  blocked(x,z){
    const b=this.world.nearestBuilding(x,z);
    return !!b;
  }
  update(dt){
    if(!this.active)return;
    const forward=(this.keys.has('KeyW')||this.keys.has('ArrowUp')?1:0)-(this.keys.has('KeyS')||this.keys.has('ArrowDown')?1:0);
    const side=(this.keys.has('KeyD')?1:0)-(this.keys.has('KeyA')?1:0);
    const fast=this.keys.has('ShiftLeft')||this.keys.has('ShiftRight');
    const f=new THREE.Vector3(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
    const r=new THREE.Vector3(Math.cos(this.yaw),0,-Math.sin(this.yaw));
    const dir=f.multiplyScalar(forward).add(r.multiplyScalar(side));
    if(dir.lengthSq()>1)dir.normalize();
    const velocity=dir.multiplyScalar(this.speed*(fast?1.65:1));
    const pos=this.camera.position;
    const nx=pos.x+velocity.x*dt,nz=pos.z+velocity.z*dt;
    if(!this.blocked(nx,nz))pos.set(nx,pos.y,nz);
    else{
      if(!this.blocked(nx,pos.z))pos.x=nx;
      if(!this.blocked(pos.x,nz))pos.z=nz;
    }
    if(this.grounded&&this.keys.has('Space')){this.velocity.y=this.jumpSpeed;this.grounded=false;}
    this.keys.delete('Space');
    this.velocity.y-=14*dt;
    pos.y+=this.velocity.y*dt;
    if(pos.y<=this.height){pos.y=this.height;this.velocity.y=0;this.grounded=true;}
    this.camera.rotation.order='YXZ';
    this.camera.rotation.y=this.yaw;this.camera.rotation.x=this.pitch;
  }
  dispose(){
    this.exit();window.removeEventListener('keydown',this.onKeyDown);window.removeEventListener('keyup',this.onKeyUp);
    document.removeEventListener('mousemove',this.onMouse);document.removeEventListener('pointerlockchange',this.onLock);
  }
}

class MinHeap {
  constructor(){this.a=[];}
  push(item){this.a.push(item);let i=this.a.length-1;while(i>0){const p=(i-1)>>1;if(this.a[p].score<=item.score)break;this.a[i]=this.a[p];i=p;}this.a[i]=item;}
  pop(){if(!this.a.length)return null;const root=this.a[0],last=this.a.pop();if(this.a.length){let i=0;while(true){let c=i*2+1;if(c>=this.a.length)break;if(c+1<this.a.length&&this.a[c+1].score<this.a[c].score)c++;if(this.a[c].score>=last.score)break;this.a[i]=this.a[c];i=c;}this.a[i]=last;}return root;}
  get size(){return this.a.length;}
}
export class RoadNavigator {
  constructor(world){this.world=world;this.nodes=new Map();this.edges=new Map();this.ready=false;}
  build(){
    this.nodes.clear();this.edges.clear();
    const addNode=p=>{const k=keyOf(p.x,p.z);if(!this.nodes.has(k)){this.nodes.set(k,{key:k,x:p.x,z:p.z});this.edges.set(k,[]);}return k;};
    for(const way of this.world.roadEdges){
      if(way.properties?.highway==='railway')continue;
      const pts=way.points;if(pts.length<2)continue;
      const keys=pts.map(addNode),oneway=String(way.properties?.oneway||'')==='yes';
      for(let i=1;i<pts.length;i++){
        const a=keys[i-1],b=keys[i],u=pts[i-1],v=pts[i],cost=Math.hypot(v.x-u.x,v.z-u.z);
        if(cost>0){this.edges.get(a).push({to:b,cost});if(!oneway)this.edges.get(b).push({to:a,cost});}
      }
    }
    this.ready=this.nodes.size>0;return this.ready;
  }
  nearest(point){
    let found=null,best=Infinity;
    for(const n of this.nodes.values()){const d=(n.x-point.x)**2+(n.z-point.z)**2;if(d<best){best=d;found=n;}}
    return found;
  }
  route(start,end){
    if(!this.ready&&!this.build())return null;
    const s=this.nearest(start),g=this.nearest(end);if(!s||!g)return null;
    const open=new MinHeap(),came=new Map(),gScore=new Map([[s.key,0]]);
    const heuristic=k=>{const n=this.nodes.get(k);return Math.hypot(n.x-g.x,n.z-g.z);};
    open.push({key:s.key,score:heuristic(s.key)});const closed=new Set();
    while(open.size){
      const current=open.pop().key;if(current===g.key){
        const path=[current];let k=current;while(came.has(k)){k=came.get(k);path.push(k);}path.reverse();
        return path.map(id=>this.nodes.get(id));
      }
      if(closed.has(current))continue;closed.add(current);
      for(const edge of this.edges.get(current)||[]){if(closed.has(edge.to))continue;const tentative=(gScore.get(current)??Infinity)+edge.cost;if(tentative<(gScore.get(edge.to)??Infinity)){came.set(edge.to,current);gScore.set(edge.to,tentative);open.push({key:edge.to,score:tentative+heuristic(edge.to)});}}
    }
    return null;
  }
}
export class TaxiRide {
  constructor(scene){
    this.scene=scene;this.group=new THREE.Group();this.group.name='Mumbai black and yellow taxi';
    const yellow=new THREE.MeshStandardMaterial({color:0xe0bd36,roughness:.6}),black=new THREE.MeshStandardMaterial({color:0x20282b,roughness:.65}),glass=new THREE.MeshStandardMaterial({color:0x294b58,roughness:.25,metalness:.3}),wheel=new THREE.MeshStandardMaterial({color:0x161a1c});
    const add=(x,y,z,w,h,d,m)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;this.group.add(o);return o;};
    add(0,.48,0,1.72,.66,3.15,yellow);add(0,1.02,-.22,1.42,.58,1.62,black);add(0,1.02,-.20,1.46,.50,1.60,glass);add(0,.88,1.05,1.6,.2,.52,black);
    for(const x of[-.88,.88])for(const z of[-1.0,1.0]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.18,16),wheel);w.rotation.z=Math.PI/2;w.position.set(x,.34,z);this.group.add(w);}
    this.scene.add(this.group);this.path=[];this.progress=0;this.speed=0;this.active=false;
  }
  start(path){if(!path||path.length<2)return false;this.path=path;this.progress=0;this.speed=0;this.active=true;const p=path[0];this.group.position.set(p.x,0,p.z);return true;}
  update(dt,keys){
    if(!this.active||this.path.length<2)return;
    const gas=keys.has('KeyW')||keys.has('ArrowUp'),brake=keys.has('KeyS')||keys.has('ArrowDown');
    this.speed=THREE.MathUtils.clamp(this.speed+((gas?12:0)-(brake?20:1.7))*dt,0,16);
    const lengths=[0];let total=0;for(let i=1;i<this.path.length;i++){total+=Math.hypot(this.path[i].x-this.path[i-1].x,this.path[i].z-this.path[i-1].z);lengths.push(total);}
    if(total<1)return;this.progress=Math.min(total,this.progress+this.speed*dt);
    let i=1;while(i<lengths.length-1&&lengths[i]<this.progress)i++;
    const span=(lengths[i]-lengths[i-1])||1,t=(this.progress-lengths[i-1])/span,a=this.path[i-1],b=this.path[i];
    this.group.position.set(THREE.MathUtils.lerp(a.x,b.x,t),0,THREE.MathUtils.lerp(a.z,b.z,t));
    this.group.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);
    if(this.progress>=total){this.active=false;this.speed=0;}
  }
  dispose(){this.scene.remove(this.group);this.group.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});}
}
