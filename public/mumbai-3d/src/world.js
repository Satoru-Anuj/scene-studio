import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { project, unproject, buildingHeight, roadWidth } from './geo.js';
import { createLandmarkModel } from './landmarks.js';

const palette = {
  road: new THREE.MeshStandardMaterial({ color: 0x343b3d, roughness: 0.96 }),
  motorway: new THREE.MeshStandardMaterial({ color: 0x2c3438, roughness: 0.94 }),
  rail: new THREE.MeshStandardMaterial({ color: 0x58696e, roughness: 0.66, metalness: 0.45 }),
  water: new THREE.MeshStandardMaterial({ color: 0x16485a, roughness: 0.22, metalness: 0.22, transparent: true, opacity: 0.94 }),
  green: new THREE.MeshStandardMaterial({ color: 0x4d7252, roughness: 0.98 }),
  building: [
    new THREE.MeshStandardMaterial({ color: 0xb7aa96, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: 0x9b8d7c, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0x87999b, roughness: 0.72, metalness: 0.06 }),
    new THREE.MeshStandardMaterial({ color: 0x6f858e, roughness: 0.5, metalness: 0.16 }),
    new THREE.MeshStandardMaterial({ color: 0xc2b99f, roughness: 0.9 })
  ]
};

const BUILDING_TAGS = new Set(['apartments','residential','house','commercial','retail','office','hotel','industrial','school','university','hospital','church','temple','mosque','garage','shed','warehouse','yes']);
function coordsToLocal(ring) { return ring.map(c => project(c[0], c[1])); }
function polygonShape(ring) {
  const pts = coordsToLocal(ring);
  if (pts.length < 3) return null;
  const shape = new THREE.Shape();
  shape.moveTo(pts[0].x, -pts[0].z);
  for (let i=1;i<pts.length;i++) shape.lineTo(pts[i].x, -pts[i].z);
  shape.closePath();
  return shape;
}
function polygonGroups(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}
function worldLine(points, width, y) {
  if (points.length < 2) return null;
  const verts=[], indices=[];
  for(let i=0;i<points.length;i++){
    const p=points[i],prev=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)];
    const dx=next.x-prev.x,dz=next.z-prev.z,len=Math.hypot(dx,dz)||1;
    const sx=-dz/len*width/2,sz=dx/len*width/2;
    verts.push(p.x+sx,y,p.z+sz,p.x-sx,y,p.z-sz);
    if(i<points.length-1){const a=i*2,b=a+1,c=a+2,d=a+3;indices.push(a,b,c,b,d,c);}
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  g.setIndex(indices);g.computeVertexNormals();return g;
}
function coastlineWaterGeometry(points) {
  if(points.length<2)return null;
  const avgX=points.reduce((a,p)=>a+p.x,0)/points.length;
  const farX=avgX<2500?-42000:42000;
  const ring=[...points,{x:farX,z:points[points.length-1].z},{x:farX,z:points[0].z}];
  const shape=new THREE.Shape();shape.moveTo(ring[0].x,-ring[0].z);
  for(let i=1;i<ring.length;i++)shape.lineTo(ring[i].x,-ring[i].z);
  shape.closePath();const g=new THREE.ShapeGeometry(shape,1);g.rotateX(-Math.PI/2);return g;
}
function materialForBuilding(tags){
  const type=tags.building || 'yes';
  if(['office','commercial','retail','hotel'].includes(type)) return palette.building[3];
  if(['industrial','warehouse','garages'].includes(type)) return palette.building[2];
  if(['church','temple','mosque','historic'].includes(type)) return palette.building[4];
  if(['apartments','residential','house','semidetached_house','terrace'].includes(type)) return palette.building[0];
  return palette.building[1];
}
function buildingGeometry(poly, tags) {
  if (!poly || poly.length < 1) return null;
  const shape=polygonShape(poly[0]); if(!shape) return null;
  for(let h=1;h<poly.length;h++){
    const pts=coordsToLocal(poly[h]);if(pts.length<3)continue;
    const hole=new THREE.Path();hole.moveTo(pts[0].x,-pts[0].z);for(let i=1;i<pts.length;i++)hole.lineTo(pts[i].x,-pts[i].z);hole.closePath();shape.holes.push(hole);
  }
  const height=buildingHeight(tags);
  const g=new THREE.ExtrudeGeometry(shape,{depth:height.value,bevelEnabled:false,curveSegments:1,steps:1});
  g.rotateX(-Math.PI/2);
  g.computeVertexNormals();
  return {geometry:g,height};
}
function pointInPolygon2D(x,z,poly){
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if(((a.z>z)!==(b.z>z))&&(x<(b.x-a.x)*(z-a.z)/(b.z-a.z+1e-9)+a.x))inside=!inside;
  }
  return inside;
}

export class CityWorld {
  constructor(scene, onStatus=()=>{}, onFeature=()=>{}) {
    this.scene=scene;this.onStatus=onStatus;this.onFeature=onFeature;
    this.root=new THREE.Group();this.root.name='Mumbai geographic world';scene.add(this.root);
    this.landmarks=new THREE.Group();this.landmarks.name='Mumbai landmarks';this.root.add(this.landmarks);
    this.tileIndex=null;this.loaded=new Map();this.loading=new Map();this.pickables=[];this.buildingColliders=[];this.roadEdges=[];this.poi=[];
    this.layers={buildings:true,roads:true,rail:true,water:true,green:true,landmarks:true};
    this.dataState='checking';this.attribution='© OpenStreetMap contributors — https://www.openstreetmap.org/copyright';
    this.poiMap=new Map();
  }
  async init() {
    this.onStatus('Loading Mumbai location catalogue…');
    try{
      const [pois,index] = await Promise.all([
        fetch('./data/pois.json').then(r=>{if(!r.ok)throw Error('POI catalogue unavailable');return r.json();}),
        fetch('./data/tiles/index.json').then(r=>r.ok?r.json():null).catch(()=>null)
      ]);
      this.poi=pois.features||[];this.poi.forEach(p=>this.poiMap.set(p.id,p));this.addPOIMarkers();
      if(index&&Array.isArray(index.tiles)&&index.tiles.length){
        this.tileIndex=index;this.dataState='osm-imported';this.attribution=index.attribution||this.attribution;
        this.onStatus('OpenStreetMap tiles ready · '+(index.feature_count||0).toLocaleString()+' features');
      }else{
        this.dataState='live-preview-loading';
        this.onStatus('No local city tiles found · requesting live South Mumbai OSM preview…');
        await this.loadLiveSouthMumbai();
      }
    }catch(err){this.dataState='reference-only';this.onStatus('Reference-only scene · '+err.message);}
    return this;
  }
  async loadLiveSouthMumbai(){
    // Small, one-time public Overpass query for the South Mumbai vertical slice.
    // Production-wide coverage is supplied by the cached local import pipeline.
    const bbox=[18.915,72.810,18.960,72.850];
    const q='[out:json][timeout:90];('+
      'way["building"]('+bbox.join(',')+');'+
      'way["highway"]('+bbox.join(',')+');'+
      'way["railway"]('+bbox.join(',')+');'+
      'way["waterway"]('+bbox.join(',')+');'+
      'way["natural"="water"]('+bbox.join(',')+');'+
      'way["natural"="coastline"]('+bbox.join(',')+');'+
      'way["leisure"~"park|garden"]('+bbox.join(',')+');'+
      'way["landuse"~"grass|forest|recreation_ground"]('+bbox.join(',')+');'+
      'node["amenity"]('+bbox.join(',')+');'+
      ');out body geom;';
    const endpoints=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
    let last=null;
    for(const endpoint of endpoints){
      try{
        const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:'data='+encodeURIComponent(q),signal:AbortSignal.timeout(45000)});
        if(!response.ok)throw new Error('Overpass HTTP '+response.status);
        const payload=await response.json();
        const features=[];
        for(const el of payload.elements||[]){
          const tags=el.tags||{};let category=null;
          if(tags.building)category='building';else if(tags.highway)category='road';else if(tags.railway)category='rail';
          else if(tags.waterway||tags.natural==='water')category='water';
          else if(['park','garden'].includes(tags.leisure)||['grass','forest','recreation_ground'].includes(tags.landuse))category='green';
          else continue;
          if(el.type!=='way'||!el.geometry||el.geometry.length<2)continue;
          const coords=el.geometry.map(p=>[p.lon,p.lat]);
          const closed=coords.length>3&&coords[0][0]===coords[coords.length-1][0]&&coords[0][1]===coords[coords.length-1][1];
          const geometry=(closed&&['building','green','water'].includes(category))?{type:'Polygon',coordinates:[coords]}:{type:'LineString',coordinates:coords};
          features.push({type:'Feature',id:'way/'+el.id,properties:{...tags,_osm_type:'way',_osm_id:el.id,_category:category,_source:'OpenStreetMap',_confidence:'source-tagged'},geometry});
        }
        if(!features.length)throw new Error('The preview query returned no mappable features');
        this.liveFeatureCollection={type:'FeatureCollection',features};
        const group=this.buildTile({id:'live-south-mumbai'}, this.liveFeatureCollection);
        this.loaded.set('live-south-mumbai',group);
        this.dataState='live-south-mumbai';
        this.onStatus('Live OSM preview · '+features.length.toLocaleString()+' South Mumbai features · © OpenStreetMap');
        return true;
      }catch(err){last=err;}
    }
    this.dataState='reference-only';
    this.onStatus('OSM preview unavailable · run the local data pipeline for full coverage ('+(last?.message||'network unavailable')+')');
    return false;
  }
  addPOIMarkers(){
    const markerMat=new THREE.MeshStandardMaterial({color:0x78e5fb,emissive:0x174c62,emissiveIntensity:1.5,roughness:.35});
    const lineMat=new THREE.LineBasicMaterial({color:0x78deef,transparent:true,opacity:.4});
    for(const p of this.poi){
      const pos=project(p.lon,p.lat),group=new THREE.Group();group.position.set(pos.x,0,pos.z);group.userData.poi=p;
      const landmarkModel=createLandmarkModel(p.id);if(landmarkModel){landmarkModel.position.set(0,0,0);group.add(landmarkModel);group.userData.modelled=true;}
      const pedestal=new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.1,.08,20),new THREE.MeshStandardMaterial({color:0x234455,transparent:true,opacity:.72}));
      pedestal.position.y=.06;group.add(pedestal);
      const sphere=new THREE.Mesh(new THREE.SphereGeometry(.42,18,12),markerMat.clone());sphere.position.y=.55;sphere.userData.poi=p;group.add(sphere);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.77,.025,6,36),lineMat);ring.rotation.x=Math.PI/2;ring.position.y=.12;group.add(ring);
      const label=document.createElement('canvas');label.width=512;label.height=104;const ctx=label.getContext('2d');
      ctx.fillStyle='rgba(5,18,30,.86)';ctx.strokeStyle='rgba(113,221,244,.6)';ctx.lineWidth=3;ctx.beginPath();ctx.roundRect(3,3,506,98,18);ctx.fill();ctx.stroke();
      ctx.font='600 29px Manrope,Arial';ctx.fillStyle='#dcf7ff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(p.name,256,52,470);
      const tex=new THREE.CanvasTexture(label);tex.colorSpace=THREE.SRGBColorSpace;
      const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false}));sprite.scale.set(4.8,.98,1);sprite.position.y=2.1;group.add(sprite);
      this.landmarks.add(group);this.pickables.push(sphere);p.world=pos;
    }
  }
  async loadIndexTile(tile){
    if(this.loaded.has(tile.id)||this.loading.has(tile.id))return this.loading.get(tile.id);
    const task=(async()=>{
      try{
        const url='./data/tiles/'+tile.path.split('/').pop();
        const response=await fetch(url);if(!response.ok)throw new Error('Tile '+tile.id+' returned '+response.status);
        const data=await response.json();const built=this.buildTile(tile,data);
        this.loaded.set(tile.id,built);return built;
      }catch(err){this.onStatus('Could not load '+tile.id+': '+err.message);return null;}
      finally{this.loading.delete(tile.id);}
    })();
    this.loading.set(tile.id,task);return task;
  }
  async loadAround(x,z,range=1){
    if(!this.tileIndex)return;
    const hereLonLat=this.worldToLonLat(x,z),tiles=this.tileIndex.tiles;
    const ranked=tiles.map(t=>{
      const b=t.bounds,cx=(b[0]+b[2])/2,cy=(b[1]+b[3])/2,dx=(cx-hereLonLat.lon)*Math.cos(hereLonLat.lat*Math.PI/180),dy=cy-hereLonLat.lat;
      return {tile:t,d:Math.hypot(dx,dy)};
    }).sort((a,b)=>a.d-b.d);
    const selected=ranked.slice(0,Math.max(4,Math.min(16,range*4+3)));
    await Promise.all(selected.map(v=>this.loadIndexTile(v.tile)));
    this.onStatus('Geographic tiles loaded · '+this.loaded.size+' / '+tiles.length);
  }
  worldToLonLat(x,z){ return unproject(x,z); }
  async loadCorridor(ax,az,bx,bz){
    if(!this.tileIndex)return;
    const a=this.worldToLonLat(ax,az),b=this.worldToLonLat(bx,bz);
    const pad=(this.tileIndex.tile_degrees||0.08)*0.75;
    const west=Math.min(a.lon,b.lon)-pad,east=Math.max(a.lon,b.lon)+pad;
    const south=Math.min(a.lat,b.lat)-pad,north=Math.max(a.lat,b.lat)+pad;
    const candidates=this.tileIndex.tiles.filter(t=>{
      const q=t.bounds;return q[2]>=west&&q[0]<=east&&q[3]>=south&&q[1]<=north;
    }).sort((u,v)=>{
      const mid=(a.lon+b.lon)/2,lat=(a.lat+b.lat)/2,cos=Math.cos(lat*Math.PI/180);
      const score=t=>{const x=((t.bounds[0]+t.bounds[2])/2-mid)*cos,y=(t.bounds[1]+t.bounds[3])/2-lat;return x*x+y*y;};
      return score(u)-score(v);
    }).slice(0,48);
    await Promise.all(candidates.map(t=>this.loadIndexTile(t)));
    this.onStatus('Journey corridor loaded · '+this.loaded.size+' geographic tiles');
  }
  buildTile(tile,data){
    const group=new THREE.Group();group.name='OSM tile '+tile.id;group.userData.tileId=tile.id;
    const buildingGeos=new Map(),roadGeos={main:[],minor:[],water:[],rail:[]},landGeos={water:[],green:[]},pickRecords=[];
    const features=data.features||[];
    for(const f of features){
      const p=f.properties||{},cat=p._category||'';
      if(cat==='building'&&this.layers.buildings&&f.geometry){
        for(const poly of polygonGroups(f.geometry)){
          const result=buildingGeometry(poly,p);if(!result)continue;
          const mat=materialForBuilding(p);if(!buildingGeos.has(mat))buildingGeos.set(mat,[]);
          result.geometry.translate(0,.02,0);buildingGeos.get(mat).push(result.geometry);
          const pts=coordsToLocal(poly[0]);const xs=pts.map(q=>q.x),zs=pts.map(q=>q.z);
          pickRecords.push({minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs),points:pts,properties:p,height:result.height.value,confidence:result.height.confidence});
        }
      }else if(cat==='road'&&this.layers.roads&&f.geometry?.type==='LineString'){
        const pts=coordsToLocal(f.geometry.coordinates);const width=roadWidth(p);
        const geo=worldLine(pts,width,(p.highway==='footway'||p.highway==='path')?.115:.105);if(geo)(['motorway','trunk','primary'].includes(p.highway)?roadGeos.main:roadGeos.minor).push(geo);
        if(pts.length>1)this.roadEdges.push({points:pts,properties:p});
      }else if(cat==='rail'&&this.layers.rail&&f.geometry?.type==='LineString'){
        const pts=coordsToLocal(f.geometry.coordinates);const geo=worldLine(pts,4,.16);if(geo)roadGeos.rail.push(geo);if(pts.length>1)this.roadEdges.push({points:pts,properties:{...p,highway:'railway'}});
      }else if((cat==='water'||cat==='green')&&this.layers[cat]){
        for(const poly of polygonGroups(f.geometry)){
          const shape=polygonShape(poly[0]);if(!shape)continue;
          const geom=new THREE.ShapeGeometry(shape,1);geom.rotateX(-Math.PI/2);
          const mat=cat==='water'?palette.water:palette.green;
          landGeos[cat].push(geom);
        }
        if(f.geometry?.type==='LineString'){
          const pts=coordsToLocal(f.geometry.coordinates);
          if(cat==='water'&&p.natural==='coastline') { const coast=coastlineWaterGeometry(pts);if(coast)landGeos.water.push(coast); }
          else { const geo=worldLine(pts,cat==='water'?9:2,.04);if(geo)roadGeos[cat].push(geo); }
        }
      }
    }
    for(const [mat,geos] of buildingGeos){
      if(!geos.length)continue;const merged=mergeGeometries(geos,false);const mesh=new THREE.Mesh(merged,mat);mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.buildingTile=tile.id;group.add(mesh);
      geos.forEach(g=>g.dispose());
    }
    const addMerged=(list,material,name)=>{if(!list.length)return;const merged=mergeGeometries(list,false);const mesh=new THREE.Mesh(merged,material);mesh.receiveShadow=true;mesh.name=name;group.add(mesh);list.forEach(g=>g.dispose());};
    addMerged(roadGeos.main,palette.motorway,'Major roads');addMerged(roadGeos.minor,palette.road,'Local roads');addMerged(roadGeos.rail,palette.rail,'Railway alignments');addMerged(roadGeos.water,palette.water,'Waterways');
    addMerged(landGeos.water,palette.water,'Water polygons');addMerged(landGeos.green,palette.green,'Green polygons');
    group.userData.buildings=pickRecords;this.buildingColliders.push(...pickRecords);
    this.root.add(group);
    return group;
  }
  setLayers(layers){
    this.layers={...this.layers,...layers};
    this.landmarks.visible=!!this.layers.landmarks;
    for(const [id,group] of this.loaded){group.visible=true;this.root.remove(group);group.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
    this.loaded.clear();this.buildingColliders=[];this.roadEdges=[];
    if(this.liveFeatureCollection){const group=this.buildTile({id:'live-south-mumbai'},this.liveFeatureCollection);this.loaded.set('live-south-mumbai',group);}
  }
  pick(raycaster){
    const hits=raycaster.intersectObjects(this.landmarks.children,true);
    for(const hit of hits){let node=hit.object;while(node&&!(node.userData&&node.userData.poi))node=node.parent;if(node&&node.userData.poi){const p=node.userData.poi;this.onFeature(p);return p;}}
    return null;
  }
  nearestBuilding(x,z){
    let best=null,bestD=Infinity;
    for(const b of this.buildingColliders){
      if(x<b.minX-2||x>b.maxX+2||z<b.minZ-2||z>b.maxZ+2)continue;
      if(!pointInPolygon2D(x,z,b.points))continue;
      const d=(x-(b.minX+b.maxX)/2)**2+(z-(b.minZ+b.maxZ)/2)**2;
      if(d<bestD){best=b;bestD=d;}
    }
    return best;
  }
  dispose(){
    this.root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}});
    this.scene.remove(this.root);this.loaded.clear();this.loading.clear();
  }
}
