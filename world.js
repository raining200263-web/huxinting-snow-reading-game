import * as THREE from './vendor/three.module.js';
import { createActor } from './actors.js';
import { createWardrobe } from './wardrobe.js';
import { paintInkStroke } from './ink.js';

const clamp=THREE.MathUtils.clamp, lerp=THREE.MathUtils.lerp;
const Y=new THREE.Vector3(0,1,0);
let seed=1632; function rnd(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
const mat=(c,other={})=>new THREE.MeshStandardMaterial({color:c,roughness:.94,...other});
function addMesh(parent,geometry,material,x=0,y=0,z=0){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.receiveShadow=true;parent.add(m);return m;}
function beam(parent,a,b,r,material){const v1=new THREE.Vector3(...a),v2=new THREE.Vector3(...b);const m=addMesh(parent,new THREE.CylinderGeometry(r*.85,r,v1.distanceTo(v2),7),material);m.position.copy(v1).add(v2).multiplyScalar(.5);m.quaternion.setFromUnitVectors(Y,v2.sub(v1).normalize());return m;}
const ease=t=>t*t*(3-2*t);

export class SnowWorld {
 constructor(canvas){
  this.canvas=canvas;this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.15;
  this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#d3dfdf');this.scene.fog=new THREE.FogExp2('#d3dfdf',.0125);this.lakeFog=this.scene.fog;
  this.camera=new THREE.PerspectiveCamera(49,1,.1,900);this.camera.position.set(14,6,33);this.look=new THREE.Vector3(0,1,-30);this.camera.lookAt(this.look);
  this.lake=new THREE.Group();this.scene.add(this.lake);this.gallery=new THREE.Group();this.gallery.visible=false;this.scene.add(this.gallery);
  this.ambient=new THREE.HemisphereLight('#edf4ec','#536d78',2.6);this.scene.add(this.ambient);
  this.sun=new THREE.DirectionalLight('#fff1cd',2.2);this.sun.position.set(-25,45,20);this.sun.castShadow=true;this.sun.shadow.mapSize.set(1024,1024);Object.assign(this.sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:1,far:110});this.sun.shadow.bias=-.0005;this.scene.add(this.sun);this.scene.add(this.sun.target);
  this.snowLevel=.18;this.night=0;this.mode='overview';this.motion=null;this.boatYaw=0;this.lookYaw=0;this.lookPitch=.04;this.speed=0;this.guided=false;this.routeStart=new THREE.Vector3(0,0,70);this.target=new THREE.Vector3(0,0,-35);this.travelled=0;this.onSailProgress=null;this.onArrive=null;this.sailing=false;this.returning=false;this.pose='sit';this.drinkPhase=0;this.guestPose='sit';this.greetPhase=0;this.toastPhase=0;this.sitPhase=0;this.farewellPhase=0;this.galleryMode=false;
  this.buildWater();this.buildLand();this.buildFrostBranch();this.buildPavilion();this.buildBoat();this.buildFirstPersonCup();this.buildShoreDock();this.buildSnow();this.buildGallery();this.buildWardrobe();this.resize();window.addEventListener('resize',()=>this.resize());
 }
 resize(){const w=innerWidth,h=innerHeight;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.fov=this.mode==='firstDrink'&&this.camera.aspect<1?76:49;this.camera.updateProjectionMatrix();if(this.mode==='wardrobe')this.setView('wardrobe',0);}
 buildWater(){
  const uniforms={time:{value:0},fogColor:{value:new THREE.Color('#c9d8db')},night:{value:0}};this.waterUniforms=uniforms;
  const wm=new THREE.ShaderMaterial({uniforms,vertexShader:`varying vec3 vP; uniform float time; void main(){vec3 p=position; p.z+=sin(p.x*.085+time*.23)*.06+sin(p.y*.14+time*.33)*.025; vec4 w=modelMatrix*vec4(p,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,fragmentShader:`varying vec3 vP; uniform float time;uniform vec3 fogColor;uniform float night;void main(){float r=sin(vP.x*1.3+sin(vP.z*.65+time*.45)*1.4+time*.35)*.5+.5;float s=pow(r,16.)*.035;float mist=1.-exp(-length(vP.xz-cameraPosition.xz)*.012);vec3 day=vec3(.40,.52,.56);vec3 dusk=vec3(.24,.35,.40);vec3 c=mix(day,dusk,night)+s;c=mix(c,fogColor,mist*.82);gl_FragColor=vec4(c,1.);}`});
  const w=addMesh(this.lake,new THREE.PlaneGeometry(900,900,70,70),wm,0,-.16,0);w.rotation.x=-Math.PI/2;w.receiveShadow=false;
  this.rippleGroup=new THREE.Group();this.lake.add(this.rippleGroup);const rippleMat=new THREE.MeshBasicMaterial({color:'#d3ded8',transparent:true,opacity:.1,side:THREE.DoubleSide,depthWrite:false});
  for(let i=0;i<95;i++){const m=addMesh(this.rippleGroup,new THREE.PlaneGeometry(1+rnd()*7,.035+rnd()*.06),rippleMat,(rnd()-.5)*160,-.08,rnd()*150-90);m.rotation.x=-Math.PI/2;}
 }
 buildLand(){
  this.snowMat=mat('#829998');this.darkRock=mat('#6b8186');this.branchMat=mat('#52646a');this.frostMat=mat('#dbe4dd');this.roofSnow=mat('#c9d9d6');
  for(let layer=0;layer<4;layer++){
   const z=-68-layer*30,verts=[],indices=[],steps=100;let heights=[];
   for(let i=0;i<=steps;i++){const x=-190+i*3.8;const h=6+Math.pow(Math.abs(Math.sin(x*.026+layer*.94)),1.8)*(18+layer*6)+Math.sin(x*.071+layer)*4+rnd()*1.3;heights.push(h);verts.push(x,-1,z+Math.sin(x*.028)*5,x,h,z);}
   for(let i=0;i<steps;i++){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setIndex(indices);g.computeVertexNormals();const c=new THREE.Color(['#9aaeb1','#a7b8b9','#b7c6c4','#c6d1ce'][layer]);addMesh(this.lake,g,mat(c,{side:THREE.DoubleSide}));
  }
  const shore=addMesh(this.lake,new THREE.SphereGeometry(30,32,12),this.snowMat,-27,-3.4,32);shore.scale.set(1,.13,1.15);
  for(let i=0;i<18;i++){const a=rnd()*Math.PI*2;this.makeTree(-24+Math.cos(a)*(14+rnd()*10),.1,28+Math.sin(a)*(12+rnd()*12),.7+rnd()*.8);}
  this.longDike=new THREE.Group();this.lake.add(this.longDike);this.makeDike([{x:.05,y:.25},{x:.95,y:.27}]);
 }
 makeTree(x,y,z,scale=1,parent=this.lake){
  const tree=new THREE.Group();tree.position.set(x,y,z);tree.scale.setScalar(scale);parent.add(tree);
  const trunk=[[0,0,0],[.1,1.6,0],[-.12,3.1,.05],[.1,4.2,.03]];beam(tree,trunk[0],trunk[1],.12,this.branchMat);beam(tree,trunk[1],trunk[2],.085,this.branchMat);beam(tree,trunk[2],trunk[3],.045,this.branchMat);
  for(let i=0;i<7;i++){const yy=1.4+i*.35,side=i%2?-1:1;const a=[0,yy,0],b=[side*(.5+rnd()*.65),yy+.5,(rnd()-.5)*.6],c=[b[0]+side*.5,b[1]+.45,b[2]+(rnd()-.5)*.4];beam(tree,a,b,.035,this.branchMat);beam(tree,b,c,.017,this.branchMat);beam(tree,[a[0],a[1]+.04,a[2]],[b[0],b[1]+.04,b[2]],.032,this.frostMat);}
  return tree;
 }
 buildFrostBranch(){
  const tree=new THREE.Group();tree.position.set(-22,.15,29);this.lake.add(tree);
  const bark=mat('#4c5a58'),ice=mat('#f4f7eb',{roughness:.35,emissive:'#b9d2ce',emissiveIntensity:.16});
  beam(tree,[0,0,0],[-.1,1.7,0],.095,bark);beam(tree,[-.1,1.7,0],[.05,2.75,0],.06,bark);
  const branches=[[[ -1.7,2.2,.04],[-.7,2.45,.04],[.25,2.55,0],[1.55,2.9,-.1]]];
  for(let i=0;i<5;i++){const x=-1.1+i*.55,y=2.35+i*.11;branches.push([[x,y,0],[x+.18,y+.32,.05],[x+.48,y+.65,-.04]]);}
  const needleGeometry=new THREE.ConeGeometry(.007,.12,4),dummy=new THREE.Object3D(),normal=new THREE.Vector3(),side=new THREE.Vector3(),up=new THREE.Vector3(0,0,1);
  for(let b=0;b<branches.length;b++){
   const curve=new THREE.CatmullRomCurve3(branches[b].map(p=>new THREE.Vector3(...p)));addMesh(tree,new THREE.TubeGeometry(curve,28,b===0?.036:.018,7,false),bark);
   const count=b===0?480:145,needles=new THREE.InstancedMesh(needleGeometry,ice,count);needles.frustumCulled=false;
   for(let i=0;i<count;i++){
    const t=rnd(),tangent=curve.getTangent(t).normalize();normal.crossVectors(tangent,up).normalize();side.crossVectors(tangent,normal).normalize();const angle=rnd()*Math.PI*2;
    const direction=normal.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle));direction.y=Math.abs(direction.y)*.8+.3;direction.normalize();
    dummy.position.copy(curve.getPoint(t)).addScaledVector(direction,b===0?.062:.043);dummy.quaternion.setFromUnitVectors(Y,direction);dummy.scale.set(.6+rnd()*.7,.55+rnd()*1.2,.6+rnd()*.7);dummy.updateMatrix();needles.setMatrixAt(i,dummy.matrix);
   }tree.add(needles);
  }
  this.frostBranch=tree;
 }
 buildWardrobe(){
  this.wardrobe=createWardrobe();this.wardrobe.visible=false;this.scene.add(this.wardrobe);this.wardrobeOpen=0;this.wardrobeOpenTarget=0;this.wardrobePhases={coat:0,fire:0,fan:0};this.wardrobeTargets={coat:0,fire:0,fan:0};this.wardrobeRest={};
  const floor=addMesh(this.wardrobe,new THREE.PlaneGeometry(24,22),mat('#a8a18d'),0,-.045,3);floor.rotation.x=-Math.PI/2;addMesh(this.wardrobe,new THREE.PlaneGeometry(22,10),mat('#d7d5c8'),0,4,-.98);
  addMesh(this.wardrobe,new THREE.PlaneGeometry(2,2.6),new THREE.MeshBasicMaterial({color:'#eef0df'}),-4.4,2.7,-.96);for(let i=0;i<5;i++)addMesh(this.wardrobe,new THREE.BoxGeometry(.035,2.65,.035),mat('#8a8e7c'),-5.4+i*.5,2.7,-.93);
  for(const[k,item]of Object.entries(this.wardrobe.userData.items))this.wardrobeRest[k]={position:item.position.clone(),scale:item.scale.clone()};
 }
 setWardrobe(open,items=[],instant=false){
  this.wardrobeOpenTarget=open?1:0;if(instant)this.wardrobeOpen=this.wardrobeOpenTarget;
  for(const k of ['coat','fire','fan']){this.wardrobeTargets[k]=items.includes(k)?1:0;if(instant)this.wardrobePhases[k]=this.wardrobeTargets[k];}
  this.updateWardrobe(0);
 }
 updateWardrobe(dt){
  this.wardrobeOpen=lerp(this.wardrobeOpen,this.wardrobeOpenTarget,Math.min(1,dt*6));const doors=this.wardrobe.userData.doors;doors[0].rotation.y=-this.wardrobeOpen*1.88;doors[1].rotation.y=this.wardrobeOpen*1.88;
  for(const[k,item]of Object.entries(this.wardrobe.userData.items)){const rest=this.wardrobeRest[k];this.wardrobePhases[k]=lerp(this.wardrobePhases[k],this.wardrobeTargets[k],Math.min(1,dt*7));const p=this.wardrobePhases[k];item.position.copy(rest.position);item.position.z+=p*1.7;item.position.y+=Math.sin(p*Math.PI)*.6;item.scale.copy(rest.scale).multiplyScalar(1-p*.95);item.visible=p<.985;}
 }
 projectPoint(point){const v=point.clone().project(this.camera);return{x:(v.x*.5+.5)*innerWidth,y:(-v.y*.5+.5)*innerHeight};}
 guestSpeechAnchor(){return this.projectPoint(this.guestA.userData.head.localToWorld(new THREE.Vector3(0,.56,0)));}
 seatAnchor(){return this.projectPoint(this.pavilion.localToWorld(new THREE.Vector3(-.3,.55,1.6)));}
 wardrobeHotspots(){
  const result={};for(const[k,p]of Object.entries(this.wardrobe.userData.focus)){const v=p.clone().applyMatrix4(this.wardrobe.matrixWorld).project(this.camera);result[k]={x:(v.x*.5+.5)*innerWidth,y:(-v.y*.5+.5)*innerHeight};}return result;
 }
 makeDike(points){
  while(this.longDike.children.length){const c=this.longDike.children.pop();c.geometry?.dispose();}
  const pts=points.map(p=>new THREE.Vector3((p.x-.5)*110,.02,-65+p.y*30));if(pts.length<2)return;
  const curve=new THREE.CatmullRomCurve3(pts);const base=addMesh(this.longDike,new THREE.TubeGeometry(curve,Math.max(24,pts.length*2),.38,5,false),this.darkRock);base.scale.y=.45;
  const top=addMesh(this.longDike,new THREE.TubeGeometry(curve,Math.max(24,pts.length*2),.28,5,false),this.snowMat,0,.16,0);top.scale.y=.4;
 }
 roofGeometry(){
  const rings=[[.32,5.7],[.9,5.05],[1.7,4.32],[2.7,3.83],[3.9,3.65]],verts=[],ids=[],n=36;
  for(let k=0;k<rings.length;k++){const[r,h]=rings[k];for(let i=0;i<=n;i++){const a=i/n*Math.PI*2;const corner=(1+Math.cos(a*6))*.5;verts.push(Math.sin(a)*r,h+corner*.20*(k/(rings.length-1))**3,Math.cos(a)*r);}}
  for(let k=0;k<rings.length-1;k++)for(let i=0;i<n;i++){const a=k*(n+1)+i,b=a+n+1;ids.push(a,b,a+1,b,b+1,a+1);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setIndex(ids);g.computeVertexNormals();return g;
 }
 buildPavilion(){
  this.pavilion=new THREE.Group();this.pavilion.position.copy(this.target);this.lake.add(this.pavilion);const p=this.pavilion;
  const stone=mat('#9daaa5'),wood=mat('#4c5e5a'),roof=mat('#465a5a'),blanket=mat('#9b9480');
  const island=addMesh(p,new THREE.SphereGeometry(7,32,12),this.snowMat,0,-1,0);island.scale.y=.2;
  addMesh(p,new THREE.CylinderGeometry(3.7,4,.42,6),stone,0,.23,0);addMesh(p,new THREE.CylinderGeometry(3.48,3.48,.09,6),mat('#b9c4b8'),0,.48,0);
  for(let i=0;i<6;i++){const a=i*Math.PI/3;const x=Math.sin(a)*2.75,z=Math.cos(a)*2.75;addMesh(p,new THREE.CylinderGeometry(.12,.15,3.2,10),wood,x,2.08,z);const b=a+Math.PI/3;beam(p,[x,3.45,z],[Math.sin(b)*2.75,3.45,Math.cos(b)*2.75],.13,wood);if(i!==0&&i!==5){beam(p,[x,1.05,z],[Math.sin(b)*2.75,1.05,Math.cos(b)*2.75],.055,wood);}}
  addMesh(p,this.roofGeometry(),roof);addMesh(p,this.roofGeometry(),this.roofSnow,0,.07,0);addMesh(p,new THREE.SphereGeometry(.22,12,8),wood,0,5.83,0).scale.y=1.8;
  const floor=addMesh(p,new THREE.PlaneGeometry(3.5,2.35),blanket,0,.538,-.5);floor.rotation.x=-Math.PI/2;
  for(let i=0;i<10;i++){const fringe=addMesh(p,new THREE.BoxGeometry(.02,.015,.12),mat('#c5bda1'),-1.55+i*.34,.55,.72);}
  this.guestA=createActor('guestA');this.guestA.position.set(-.9,.55,-.5);this.guestA.rotation.y=1.05;p.add(this.guestA);
  this.guestB=createActor('guestB');this.guestB.position.set(.9,.55,-.9);this.guestB.rotation.y=-.85;p.add(this.guestB);
  this.boy=createActor('boy');this.boy.position.set(2.4,.55,.5);this.boy.rotation.y=-1.3;p.add(this.boy);
  this.landZhang=createActor('zhang');this.landZhang.position.set(-.3,.55,1.6);this.landZhang.rotation.y=Math.PI;this.landZhang.visible=false;p.add(this.landZhang);
  this.fire=this.makeFire(p,1.8,.65,.4,1);this.fireLight=new THREE.PointLight('#ffb65c',5.5,8,2);this.fireLight.position.set(1.8,1.2,.4);p.add(this.fireLight);
  for(let i=0;i<9;i++){addMesh(p,new THREE.BoxGeometry(1.7,.13,.31),wood,0,.12,4+i*.33);}beam(p,[-.8,.12,3.8],[-.8,.12,6.9],.07,wood);beam(p,[.8,.12,3.8],[.8,.12,6.9],.07,wood);
  this.steam=new THREE.Group();this.steam.position.set(1.4,0,-.1);p.add(this.steam);for(let i=0;i<5;i++){const m=addMesh(this.steam,new THREE.SphereGeometry(.12,8,6),new THREE.MeshBasicMaterial({color:'#e5e5d8',transparent:true,opacity:.12,depthWrite:false}),.4,1+i*.18,.5);m.userData.offset=i;}
 }
 makeFire(parent,x,y,z,s=1){const g=new THREE.Group();g.position.set(x,y,z);g.scale.setScalar(s);parent.add(g);addMesh(g,new THREE.CylinderGeometry(.21,.28,.35,12),mat('#4a4a40'),0,.15,0);addMesh(g,new THREE.CylinderGeometry(.15,.15,.03,10),new THREE.MeshBasicMaterial({color:'#ec8640'}),0,.31,0);addMesh(g,new THREE.SphereGeometry(.17,12,8),mat('#8c8069'),0,.46,0);addMesh(g,new THREE.TorusGeometry(.16,.022,6,16),mat('#5b5c4f'),0,.58,0).rotation.x=Math.PI/2;beam(g,[.12,.47,0],[.28,.54,0],.045,mat('#8c8069'));return g;}
 buildBoat(){
  this.boat=new THREE.Group();this.boat.position.copy(this.routeStart);this.boat.position.y=.04;this.lake.add(this.boat);const wood=mat('#635f51'),inside=mat('#8e8b73');
  const shape=new THREE.Shape();shape.moveTo(0,-3.2);shape.bezierCurveTo(-1.05,-2.5,-1.05,1.95,0,3.2);shape.bezierCurveTo(1.05,1.95,1.05,-2.5,0,-3.2);
  const hull=addMesh(this.boat,new THREE.ExtrudeGeometry(shape,{depth:.32,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.12,bevelThickness:.12,curveSegments:24}),wood);hull.rotation.x=-Math.PI/2;hull.position.y=-.2;
  const deck=addMesh(this.boat,new THREE.ShapeGeometry(shape),inside,0,.18,0);deck.rotation.x=-Math.PI/2;
  for(const side of[-1,1]){const pts=[new THREE.Vector3(0,.25,-3.15),new THREE.Vector3(side*.75,.40,-1.8),new THREE.Vector3(side*.8,.43,.8),new THREE.Vector3(side*.45,.38,2.6),new THREE.Vector3(0,.25,3.15)];addMesh(this.boat,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),40,.08,7,false),wood);}
  for(let i=0;i<13;i++)addMesh(this.boat,new THREE.BoxGeometry(1.42,.025,.025),wood,0,.19,-2+i*.32);
  this.boatZhang=createActor('zhang');this.boatZhang.position.set(0,.22,-.35);this.boatZhang.rotation.y=Math.PI;this.boat.add(this.boatZhang);
  this.boatman=createActor('boatman');this.boatman.position.set(.1,.22,2.15);this.boatman.rotation.y=Math.PI;this.boat.add(this.boatman);
  this.thirdPerson=createActor('guestA',{robe:'#9d9987',trim:'#625f50',height:1.65});this.thirdPerson.position.set(.12,.22,.8);this.thirdPerson.rotation.y=Math.PI;this.boat.add(this.thirdPerson);
  this.boatFire=this.makeFire(this.boat,-.46,.25,-1.95,.6);this.boatFire.visible=false;this.boatFireLight=new THREE.PointLight('#ffbc69',2,4);this.boatFireLight.position.set(-.46,.8,-1.95);this.boatFireLight.visible=false;this.boat.add(this.boatFireLight);
 }
 buildFirstPersonCup(){
  this.scene.add(this.camera);this.handCup=new THREE.Group();this.camera.add(this.handCup);this.handCup.visible=false;
  const sleeve=addMesh(this.handCup,new THREE.CylinderGeometry(.085,.12,.35,14),mat('#7e918e'),.06,-.19,.07);sleeve.rotation.z=-.5;
  addMesh(this.handCup,new THREE.SphereGeometry(1,14,10),mat('#d6b497'),.025,-.025,.025).scale.set(.065,.085,.055);
  addMesh(this.handCup,new THREE.CylinderGeometry(.085,.055,.12,18),mat('#dedbc8'),0,.04,-.025);
  addMesh(this.handCup,new THREE.TorusGeometry(.08,.008,7,20),mat('#b5b79e'),0,.1,-.025).rotation.x=Math.PI/2;
  addMesh(this.handCup,new THREE.CylinderGeometry(.073,.073,.003,18),mat('#8c8061'),0,.1,-.025);
 }
 buildShoreDock(){
  this.shoreDock=new THREE.Group();this.lake.add(this.shoreDock);const wood=mat('#777461');
  const bank=addMesh(this.shoreDock,new THREE.SphereGeometry(13,24,12),this.snowMat,0,-1.25,15);bank.scale.set(1,.14,1);
  for(let i=0;i<18;i++)addMesh(this.shoreDock,new THREE.BoxGeometry(2,.1,.36),wood,0,.22,1.8+i*.37);
  for(const x of [-.85,.85]){beam(this.shoreDock,[x,.07,2],[x,.07,8.2],.08,wood);for(const z of [3,6,8])addMesh(this.shoreDock,new THREE.CylinderGeometry(.08,.09,1,7),wood,x,.18,z);}
  this.makeTree(-4,0,14,.8,this.shoreDock);this.makeTree(4,0,17,1.1,this.shoreDock);this.shoreDock.position.copy(this.routeStart);
 }
 setAtShore(){this.stopSailing();this.landZhang.visible=false;this.boatZhang.visible=true;this.boat.position.copy(this.routeStart);this.boat.position.y=.05;this.boatYaw=Math.PI;this.boat.rotation.y=Math.PI;}
 buildSnow(){const count=2400,positions=new Float32Array(count*3),vel=[];for(let i=0;i<count;i++){positions.set([(rnd()-.5)*120,rnd()*38,(rnd()-.5)*130],i*3);vel.push(.5+rnd()*1.1);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(positions,3));const can=document.createElement('canvas');can.width=can.height=32;const c=can.getContext('2d'),gr=c.createRadialGradient(16,16,0,16,16,16);gr.addColorStop(0,'#ffffff');gr.addColorStop(.3,'#fffffff0');gr.addColorStop(1,'#ffffff00');c.fillStyle=gr;c.fillRect(0,0,32,32);this.snow=new THREE.Points(g,new THREE.PointsMaterial({size:.2,map:new THREE.CanvasTexture(can),transparent:true,opacity:.65,depthWrite:false,color:'#f7faf0'}));this.lake.add(this.snow);this.snowVel=vel;}
 buildGallery(){
  const wall=addMesh(this.gallery,new THREE.PlaneGeometry(20,10),mat('#e9e5d8'),0,3,-.4);const floor=addMesh(this.gallery,new THREE.PlaneGeometry(25,20),mat('#b6b4a5'),0,-.03,4);floor.rotation.x=-Math.PI/2;
  this.paintingCanvas=document.createElement('canvas');this.paintingCanvas.width=1600;this.paintingCanvas.height=1000;this.paintTexture=new THREE.CanvasTexture(this.paintingCanvas);this.paintTexture.colorSpace=THREE.SRGBColorSpace;
  addMesh(this.gallery,new THREE.BoxGeometry(5.35,3.5,.13),mat('#675e4d'),-.7,2.7,-.22);addMesh(this.gallery,new THREE.BoxGeometry(5.12,3.28,.09),mat('#f3eedb'),-.7,2.7,-.12);addMesh(this.gallery,new THREE.PlaneGeometry(4.8,3),new THREE.MeshBasicMaterial({map:this.paintTexture}),-.7,2.7,-.06);
  this.liu=createActor('liu');this.liu.position.set(1.8,0,1.35);this.liu.rotation.y=-2.65;this.gallery.add(this.liu);
 }
 setSnow(v){this.snowLevel=clamp(v,0,1);this.snowMat.color.copy(new THREE.Color('#809595')).lerp(new THREE.Color('#e4e8df'),v);this.frostMat.color.copy(new THREE.Color('#899b99')).lerp(new THREE.Color('#f2f2e7'),v);this.roofSnow.color.copy(new THREE.Color('#738d8f')).lerp(new THREE.Color('#e6e9dc'),v);this.snow.material.opacity=.3+v*.4;}
 setNight(v){this.night=v;const c=new THREE.Color('#d4dfdc').lerp(new THREE.Color('#9aafb8'),v);this.scene.background=c;if(this.scene.fog)this.scene.fog.color.copy(c);this.waterUniforms.fogColor.value.copy(c);this.waterUniforms.night.value=v;this.ambient.intensity=lerp(2.6,1.65,v);this.sun.intensity=lerp(2.2,.9,v);}
 setView(name,duration=2){
  this.mode=name;this.sailing=false;this.camera.fov=name==='firstDrink'&&this.camera.aspect<1?76:49;this.camera.updateProjectionMatrix();this.snow.visible=true;const indoors=name==='wardrobe'||name==='gallery';this.wardrobe.visible=name==='wardrobe';if(name!=='gallery')this.gallery.visible=false;this.lake.visible=!indoors;if(!indoors){this.scene.fog=this.lakeFog;this.setNight(this.night);}this.snow.material.opacity=name==='frost'?.3:.3+this.snowLevel*.4;if(name==='greet'||name==='pavilion'||name==='surprise')this.landZhang.visible=this.pose==='bow';else if(name==='drink')this.landZhang.visible=true;else if(name==='firstDrink')this.landZhang.visible=false;const p=this.target;let pos,look;
  if(name==='overview'){pos=[14,6,33];look=[0,1,-30];}
  else if(name==='frost'){pos=[-21.25,2.95,32.8];look=[-22,2.7,29];}
  else if(name==='snowPanorama'){pos=[-8,9.5,46];look=[0,1,-32];}
  else if(name==='wardrobe'){pos=[0,2.45,Math.max(8.3,7.6/this.camera.aspect)];look=[0,2.05,0];this.scene.fog=null;this.scene.background=new THREE.Color('#d9d7ca');this.ambient.intensity=2.4;this.sun.intensity=2.1;}
  else if(name==='boat'){pos=[this.boat.position.x+3,2.5,this.boat.position.z+5];look=[this.boat.position.x,1,this.boat.position.z-4];}
  else if(name==='wide'){pos=[this.boat.position.x+26,110,this.boat.position.z+35];look=[this.boat.position.x,0,this.boat.position.z-4];this.lakeFog.density=.0038;}
  else if(name==='pavilion'){pos=[p.x-3.1,2.6,p.z+5.6];look=[p.x,1.3,p.z-.3];}
  else if(name==='greet'){pos=[p.x-2.2,2.05,p.z+3.45];look=[p.x,1.3,p.z-.35];}
  else if(name==='surprise'){pos=[p.x-1.5,2.1,p.z+2.65];look=[p.x-.85,1.6,p.z-.5];}
  else if(name==='drink'){pos=[p.x-2.6,1.9,p.z+3.7];look=[p.x-.05,1.15,p.z+.4];}
  else if(name==='firstDrink'){pos=[p.x-.3,1.58,p.z+1.6];look=[p.x,1.48,p.z-.7];}
  else if(name==='return'){pos=[p.x+3,3.4,p.z+12];look=[p.x,1,p.z+5];}
  else if(name==='landing'){pos=[this.boat.position.x+4.5,3.3,this.boat.position.z-5];look=[this.boat.position.x,1,this.boat.position.z+3];}
  else if(name==='boatman'){pos=[this.boat.position.x-2.3,2,this.boat.position.z+3.8];look=[this.boat.position.x+.1,1.3,this.boat.position.z+1.1];}
  else if(name==='finalWide'){pos=[p.x+22,15,42];look=[p.x*.3,1,p.z*.7];}
  else if(name==='gallery'){pos=[5.5,2.65,7];look=[-.2,2,-.1];this.galleryMode=true;this.gallery.visible=true;this.lake.visible=false;this.scene.background=new THREE.Color('#d9d6c7');this.scene.fog=null;this.ambient.intensity=2.2;this.sun.intensity=1.8;}
  if(!pos)return;this.motion={from:this.camera.position.clone(),to:new THREE.Vector3(...pos),lf:this.look.clone(),lt:new THREE.Vector3(...look),t:0,duration};if(duration===0){this.camera.position.copy(this.motion.to);this.look.copy(this.motion.lt);this.motion=null;this.camera.lookAt(this.look);}
 }
 applyDrawing(layers){
  if(layers[0]?.length){const p=layers[0].flat();if(p.length>1)this.makeDike(p);}
  if(layers[1]?.[0]?.[0]){const p=layers[1][0][0];this.target.set((p.x-.5)*44,0,-48+p.y*28);this.pavilion.position.copy(this.target);this.sun.target.position.copy(this.target);this.sun.position.set(this.target.x-25,45,this.target.z+25);}
  if(layers[2]?.[0]?.length){const p=layers[2][0][0];this.routeStart.set((p.x-.5)*20,0,62+p.y*12);this.boat.position.copy(this.routeStart);this.boat.position.y=.04;
   const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d');ctx.clearRect(0,0,512,256);const pts=layers[2].flat();let minX=Math.min(...pts.map(p=>p.x)),maxX=Math.max(...pts.map(p=>p.x)),minY=Math.min(...pts.map(p=>p.y)),maxY=Math.max(...pts.map(p=>p.y));for(let i=0;i<layers[2].length;i++){const mapped=layers[2][i].map(p=>({...p,x:30+(p.x-minX)/Math.max(.02,maxX-minX)*450,y:35+(p.y-minY)/Math.max(.03,maxY-minY)*180}));paintInkStroke(ctx,mapped,{width:7,seed:i,transparent:true});}const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
   this.boatInk?.geometry.dispose();if(this.boatInk)this.boat.remove(this.boatInk);this.boatInk=addMesh(this.boat,new THREE.PlaneGeometry(1.2,2.5),new THREE.MeshBasicMaterial({map:texture,transparent:true,side:THREE.DoubleSide}),0,.212,-.7);this.boatInk.rotation.x=-Math.PI/2;
  }
 }
 setGear(on){this.boatFire.visible=on;this.boatFireLight.visible=on;}
 setAtPavilion(){this.boat.position.set(this.target.x,.04,this.target.z+8);this.boatYaw=0;this.boat.rotation.y=0;this.landZhang.position.set(-.3,.55,1.6);this.landZhang.rotation.y=Math.PI;this.landZhang.visible=true;this.boatZhang.visible=false;}
 startSailing(onProgress,onArrive,returning=false){this.sailing=true;this.returning=returning;this.galleryMode=false;this.motion=null;this.landZhang.visible=false;this.boatZhang.visible=true;this.boatman.visible=true;this.speed=0;this.guided=false;this.lookYaw=0;this.lookPitch=.035;this.onSailProgress=onProgress;this.onArrive=onArrive;if(!returning){this.boat.position.copy(this.routeStart);this.boat.position.y=.04;this.boatYaw=Math.atan2(this.routeStart.x-this.target.x,this.routeStart.z-this.target.z);}else{this.boat.position.set(this.target.x,.04,this.target.z+9);this.boatYaw=Math.PI;}this.mode='sail';this.lakeFog.density=.0125;}
 stopSailing(){this.sailing=false;this.speed=0;this.guided=false;}
 update(dt,time,input={forward:0,turn:0}){
  this.waterUniforms.time.value=time;if(this.wardrobe.visible)this.updateWardrobe(dt);
  if(this.motion){const m=this.motion;m.t+=dt;const p=ease(clamp(m.t/m.duration,0,1));this.camera.position.lerpVectors(m.from,m.to,p);this.look.lerpVectors(m.lf,m.lt,p);if(p>=1)this.motion=null;}
  if(this.sailing){
   const dest=this.returning?this.routeStart:new THREE.Vector3(this.target.x,0,this.target.z+9),dist=this.boat.position.distanceTo(dest);
   let f=input.forward,turn=input.turn;
   if(this.guided){let desired=Math.atan2(this.boat.position.x-dest.x,this.boat.position.z-dest.z);let diff=Math.atan2(Math.sin(desired-this.boatYaw),Math.cos(desired-this.boatYaw));this.boatYaw+=clamp(diff,-dt*.8,dt*.8);f=1;turn=0;}
   this.boatYaw+=turn*dt*.72;this.speed=lerp(this.speed,f>0?4.4*f:(f<0?-1.4:0),Math.min(1,dt*2));this.boat.position.x-=Math.sin(this.boatYaw)*this.speed*dt;this.boat.position.z-=Math.cos(this.boatYaw)*this.speed*dt;this.boat.position.x=clamp(this.boat.position.x,-55,55);this.boat.position.z=clamp(this.boat.position.z,-72,95);this.boat.rotation.y=this.boatYaw;
   const heading=this.boatYaw+this.lookYaw;const cp=this.boat.position.clone().add(new THREE.Vector3(-Math.sin(this.boatYaw)*.65,1.62,-Math.cos(this.boatYaw)*.65));this.camera.position.lerp(cp,Math.min(1,dt*5));this.look.copy(this.camera.position).add(new THREE.Vector3(-Math.sin(heading)*12,-this.lookPitch*10,-Math.cos(heading)*12));
   this.onSailProgress?.(dist);if(dist<4.2){this.stopSailing();this.onArrive?.();}
  }
  this.boat.position.y=.06+Math.sin(time*.8)*.035;this.boat.rotation.z=Math.sin(time*.65)*.008;this.boat.rotation.x=Math.sin(time*.9)*.005;
  this.boatZhang.visible=!this.sailing&&!this.landZhang.visible;
  this.boatZhang.userData.update(time,'sit');this.boatman.userData.update(time,this.sailing||this.mode==='return'?'row':'idle');this.thirdPerson.userData.update(time,'sit');this.guestA.userData.update(time,this.guestPose,this.guestPose==='greet'?this.greetPhase:this.guestPose==='toast'?this.toastPhase:this.farewellPhase);if(this.guestPose==='greet')this.guestA.rotation.y=lerp(1.05,-.3,ease(clamp(this.greetPhase*2,0,1)));else this.guestA.rotation.y=this.guestPose==='toast'||this.guestPose==='cupSit'?.28:1.05;this.guestB.userData.update(time,this.guestPose==='greet'?'greet':this.guestPose==='toast'?'cupSit':this.guestPose,this.guestPose==='greet'?this.greetPhase:this.farewellPhase);if(this.mode==='firstDrink')this.guestB.rotation.y=-.44;else this.guestB.rotation.y=-.85;this.boy.userData.update(time,'tend');this.landZhang.userData.update(time,this.pose,this.pose==='drink'?this.drinkPhase:this.pose==='sitdown'?this.sitPhase:this.farewellPhase);this.liu.userData.update(time,'admire');
  const pp=this.snow.geometry.attributes.position;for(let i=0;i<pp.count;i++){let y=pp.getY(i)-dt*this.snowVel[i];if(y<0)y=38;pp.setY(i,y);pp.setX(i,pp.getX(i)+Math.sin(time*.15+i)*dt*.14);}pp.needsUpdate=true;this.snow.position.x=this.camera.position.x*.35;this.snow.position.z=this.camera.position.z*.35;
  this.fireLight.intensity=5+Math.sin(time*7)*.35+Math.sin(time*12)*.15;for(const s of this.steam.children){const ph=(time*.25+s.userData.offset*.2)%1;s.position.y=1+ph;s.scale.setScalar(.6+ph);s.material.opacity=.13*(1-ph);}
  this.handCup.visible=this.mode==='firstDrink'&&this.pose==='drink';if(this.handCup.visible){const lift=Math.sin(this.drinkPhase*Math.PI);this.handCup.position.set(.27-.07*lift,-.52+.40*lift,-.7+.26*lift);this.handCup.rotation.x=.9*lift;}
  this.camera.lookAt(this.look);this.renderer.render(this.scene,this.camera);
 }
 capturePainting(){
  const originalSize=this.renderer.getSize(new THREE.Vector2()),originalAspect=this.camera.aspect;this.renderer.setSize(1400,800,false);this.camera.aspect=1.75;this.camera.updateProjectionMatrix();this.renderer.render(this.scene,this.camera);const c=this.paintingCanvas,ctx=c.getContext('2d');ctx.fillStyle='#edeadb';ctx.fillRect(0,0,c.width,c.height);const image=this.renderer.domElement;const ratio=image.width/image.height,w=1400,h=800;let sw=image.width,sh=image.height,sx=0,sy=0;if(ratio>w/h){sw=sh*w/h;sx=(image.width-sw)/2;}else{sh=sw*h/w;sy=(image.height-sh)/2;}ctx.globalAlpha=.88;ctx.filter='grayscale(1) contrast(.88) brightness(1.12)';ctx.drawImage(image,sx,sy,sw,sh,100,85,w,h);ctx.filter='none';ctx.globalAlpha=1;ctx.fillStyle='#384f50';ctx.font='38px "PMingLiU",serif';ctx.fillText('湖心亭看雪',110,950);ctx.font='21px "Microsoft JhengHei",sans-serif';ctx.fillStyle='#7a867a';ctx.fillText('一痕 · 一點 · 一芥 · 兩三粒　／　我的雪湖',870,947);ctx.strokeStyle='#a35641';ctx.lineWidth=2;ctx.strokeRect(1460,915,40,43);ctx.font='25px serif';ctx.fillStyle='#a35641';ctx.fillText('雪',1467,947);this.paintTexture.needsUpdate=true;const result=c.toDataURL('image/png');this.renderer.setSize(originalSize.x,originalSize.y,false);this.camera.aspect=originalAspect;this.camera.updateProjectionMatrix();return result;
 }
}
