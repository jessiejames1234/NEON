import * as THREE from "three";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
import {batchStaticGroup} from "../mesh-batcher.js";

export {THREE};
export const unitBoxGeometry=new RoundedBoxGeometry(1,1,1,1,.075);
export const unitSphereGeometry=new THREE.SphereGeometry(.5,8,6);
export const unitCylinderGeometry=new THREE.CylinderGeometry(.5,.5,1,8);
export const unitConeGeometry=new THREE.ConeGeometry(.5,1,8);
export const unitTorusGeometry=new THREE.TorusGeometry(.5,.08,5,12);
export const unitCapsuleGeometry=new THREE.CapsuleGeometry(.28,.44,4,8);
export const unitDiamondGeometry=new THREE.OctahedronGeometry(.5,1);
const SHARED_ENEMY_GEOS=new Set([
  unitBoxGeometry,unitSphereGeometry,unitCylinderGeometry,unitConeGeometry,
  unitTorusGeometry,unitCapsuleGeometry,unitDiamondGeometry,
]);

export function registerSharedEnemyGeometry(geo){
  if(!geo)return geo;
  geo.userData=geo.userData||{};
  geo.userData.sharedEnemyGeo=true;
  SHARED_ENEMY_GEOS.add(geo);
  return geo;
}

let modelAnisotropy=1;
const armorTextures=new Map();
const segmentDirection=new THREE.Vector3(),segmentMidpoint=new THREE.Vector3(),segmentUp=new THREE.Vector3(0,1,0);
const _ikDiff=new THREE.Vector3(),_ikDir=new THREE.Vector3(),_ikHint=new THREE.Vector3(),_ikPole=new THREE.Vector3();
const _boneRight=new THREE.Vector3(),_boneFwd=new THREE.Vector3(),_boneMat=new THREE.Matrix4();
const _armTargetLocal=new THREE.Vector3(),_armShoulderPos=new THREE.Vector3(),_armDir=new THREE.Vector3(),_armPole=new THREE.Vector3();
const _armElbowPos=new THREE.Vector3(),_armBendDir=new THREE.Vector3(),_armUpperDir=new THREE.Vector3(),_armForeDir=new THREE.Vector3();
const _armAxisX=new THREE.Vector3(),_armAxisY=new THREE.Vector3(),_armAxisZ=new THREE.Vector3(),_armMat=new THREE.Matrix4();
const _armUpperQ=new THREE.Quaternion(),_armInvUpperQ=new THREE.Quaternion(),_armForeQ=new THREE.Quaternion();
const _armWorldPt=new THREE.Vector3(),_armUpperInvMat=new THREE.Matrix4(),_armDefaultPole=new THREE.Vector3(.54,.10,-.14),_armWorldUp=new THREE.Vector3(0,1,0);
export const crawlerAnimatedHip=new THREE.Vector3(),crawlerAnimatedKnee=new THREE.Vector3(),crawlerAnimatedAnkle=new THREE.Vector3();

// Zero-GC 2-bone analytical Left-Arm IK (+Z-facing humanoid holding a rifle foregrip cleanly!)
export function solveHumanoidLeftArmIK(rootGroup,upperTorsoRig,shoulder,elbow,upperLen,foreLen,foregripAnchor,poleLocal=_armDefaultPole){
  if(!upperTorsoRig||!shoulder||!elbow||!foregripAnchor)return;
  if(rootGroup)rootGroup.updateMatrixWorld(true);
  else upperTorsoRig.updateMatrixWorld(true);
  foregripAnchor.getWorldPosition(_armWorldPt);
  _armUpperInvMat.copy(upperTorsoRig.matrixWorld).invert();
  _armTargetLocal.copy(_armWorldPt).applyMatrix4(_armUpperInvMat);

  _armShoulderPos.copy(shoulder.position);
  _armDir.subVectors(_armTargetLocal,_armShoulderPos);
  const maxReach=(upperLen+foreLen)*.985;
  const minReach=Math.abs(upperLen-foreLen)+.04;
  const rawDist=_armDir.length();
  if(rawDist<1e-5)return;
  const dist=THREE.MathUtils.clamp(rawDist,minReach,maxReach);
  _armDir.multiplyScalar(1/rawDist);

  const cosAngle=THREE.MathUtils.clamp((upperLen*upperLen+dist*dist-foreLen*foreLen)/(2*upperLen*dist),-1,1);
  const sinAngle=Math.sqrt(Math.max(0,1-cosAngle*cosAngle));

  _armPole.subVectors(poleLocal,_armShoulderPos);
  _armBendDir.copy(_armPole).addScaledVector(_armDir,-_armPole.dot(_armDir));
  if(_armBendDir.lengthSq()<1e-5)_armBendDir.set(.6,-.5,-.5);
  _armBendDir.normalize();

  _armElbowPos.copy(_armShoulderPos).addScaledVector(_armDir,upperLen*cosAngle).addScaledVector(_armBendDir,upperLen*sinAngle);

  _armUpperDir.subVectors(_armElbowPos,_armShoulderPos).normalize();
  _armAxisY.copy(_armUpperDir).negate();
  _armAxisZ.copy(_armBendDir).negate();
  _armAxisX.crossVectors(_armAxisY,_armAxisZ);
  if(_armAxisX.lengthSq()<1e-5)_armAxisX.set(1,0,0);
  else _armAxisX.normalize();
  _armAxisZ.crossVectors(_armAxisX,_armAxisY).normalize();
  _armMat.makeBasis(_armAxisX,_armAxisY,_armAxisZ);
  _armUpperQ.setFromRotationMatrix(_armMat);
  shoulder.quaternion.copy(_armUpperQ);

  _armForeDir.subVectors(_armTargetLocal,_armElbowPos).normalize();
  _armAxisY.copy(_armForeDir).negate();
  _armAxisZ.copy(_armBendDir).negate();
  _armAxisX.crossVectors(_armAxisY,_armAxisZ);
  if(_armAxisX.lengthSq()<1e-5)_armAxisX.copy(_armWorldUp);
  else _armAxisX.normalize();
  _armAxisZ.crossVectors(_armAxisX,_armAxisY).normalize();
  _armMat.makeBasis(_armAxisX,_armAxisY,_armAxisZ);
  _armForeQ.setFromRotationMatrix(_armMat);

  _armInvUpperQ.copy(_armUpperQ).invert();
  elbow.quaternion.copy(_armInvUpperQ).multiply(_armForeQ);
}

export function solveTwoBoneLegIK(hip,ankle,side,len1,len2,outKnee,outPole=null,archUp=1,archOut=.38){
  _ikDiff.subVectors(ankle,hip);
  const rawDist=_ikDiff.length();
  const maxReach=Math.max(.08,len1+len2-.006);
  const minReach=Math.max(.06,Math.abs(len1-len2)+.012);
  const dist=THREE.MathUtils.clamp(rawDist,minReach,maxReach);
  if(rawDist>1e-5)_ikDir.copy(_ikDiff).multiplyScalar(1/rawDist);
  else _ikDir.set(side,0,0);
  _ikHint.set(side*archOut,archUp,0).normalize();
  const proj=_ikHint.dot(_ikDir);
  _ikPole.copy(_ikHint).addScaledVector(_ikDir,-proj);
  if(_ikPole.lengthSq()<1e-5)_ikPole.set(0,1,0);
  else _ikPole.normalize();
  const along=(len1*len1-len2*len2+dist*dist)/(2*dist);
  const perp=Math.sqrt(Math.max(0,len1*len1-along*along));
  outKnee.copy(hip).addScaledVector(_ikDir,along).addScaledVector(_ikPole,perp);
  if(outPole)outPole.copy(_ikPole);
  return outKnee;
}

export function orientLegSegment(mesh,start,end,poleDir,fixedLength=null){
  segmentDirection.subVectors(end,start);
  const rawLen=Math.max(.001,segmentDirection.length());
  segmentDirection.multiplyScalar(1/rawLen);
  mesh.position.copy(start);
  mesh.scale.set(1,fixedLength!=null?fixedLength:rawLen,1);
  // Build twist-free basis: +Y = bone axis (start->end), +Z = outward armor face toward knee pole.
  _boneRight.crossVectors(segmentDirection,poleDir);
  if(_boneRight.lengthSq()<1e-6)_boneRight.set(1,0,0);
  else _boneRight.normalize();
  _boneFwd.crossVectors(_boneRight,segmentDirection).normalize();
  _boneMat.makeBasis(_boneRight,segmentDirection,_boneFwd);
  mesh.quaternion.setFromRotationMatrix(_boneMat);
}

export function setEnemyModelAnisotropy(value){
  modelAnisotropy=Math.max(1,Number(value)||1);
  armorTextures.forEach((texture)=>{
    texture.anisotropy=modelAnisotropy;
    texture.needsUpdate=true;
  });
}

export function alignCrawlerSegment(mesh,start,end,radius){
  segmentDirection.subVectors(end,start);
  const length=Math.max(.001,segmentDirection.length());
  segmentMidpoint.addVectors(start,end).multiplyScalar(.5);
  mesh.position.copy(segmentMidpoint);mesh.scale.set(radius,length,radius);
  mesh.quaternion.setFromUnitVectors(segmentUp,segmentDirection.multiplyScalar(1/length));
}

function armorTexture(definition){
  if(armorTextures.has(definition.id))return armorTextures.get(definition.id);
  const canvas=document.createElement("canvas");canvas.width=canvas.height=128;
  const context=canvas.getContext("2d"),baseColor=new THREE.Color(definition.stats.color);
  context.fillStyle=baseColor.getStyle();context.fillRect(0,0,128,128);
  const shade=context.createLinearGradient(0,0,128,128);
  shade.addColorStop(0,"rgba(255,255,255,.18)");shade.addColorStop(.45,"rgba(255,255,255,0)");shade.addColorStop(1,"rgba(0,0,0,.38)");
  context.fillStyle=shade;context.fillRect(0,0,128,128);
  let seed=definition.id*92821+17;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  if(definition.model.surface==="organic"){
    context.strokeStyle="rgba(210,235,230,.16)";context.lineWidth=2;
    for(let vein=0;vein<14;vein+=1){const x=random()*128,y=random()*128;context.beginPath();context.moveTo(x,y);context.bezierCurveTo(x+random()*28-14,y+random()*35-18,x+random()*38-19,y+random()*40-20,x+random()*48-24,y+random()*52-26);context.stroke();}
    context.fillStyle="rgba(5,8,18,.2)";for(let spot=0;spot<22;spot+=1){context.beginPath();context.arc(random()*128,random()*128,1+random()*4,0,Math.PI*2);context.fill();}
  }else{
    context.strokeStyle="rgba(8,16,20,.45)";context.lineWidth=3;
    for(let line=16;line<128;line+=32){context.beginPath();context.moveTo(line,0);context.lineTo(line,128);context.stroke();context.beginPath();context.moveTo(0,line);context.lineTo(128,line);context.stroke();}
    context.strokeStyle="rgba(255,255,255,.16)";context.lineWidth=1;
    for(let line=17;line<128;line+=32){context.beginPath();context.moveTo(line,0);context.lineTo(line,128);context.stroke();}
    context.strokeStyle="rgba(230,245,240,.24)";
    for(let scratch=0;scratch<16;scratch+=1){const x=random()*128,y=random()*128;context.beginPath();context.moveTo(x,y);context.lineTo(x+(random()-.5)*25,y+(random()-.5)*7);context.stroke();}
  }
  if(definition.model.hazardArmor){context.fillStyle="rgba(255,180,50,.6)";for(let stripe=-128;stripe<256;stripe+=28){context.beginPath();context.moveTo(stripe,112);context.lineTo(stripe+12,112);context.lineTo(stripe-4,128);context.lineTo(stripe-16,128);context.fill();}}
  if(definition.model.surface!=="organic"){context.fillStyle="rgba(4,10,14,.7)";context.fillRect(7,7,30,11);context.fillStyle="rgba(210,255,245,.72)";context.font="bold 8px monospace";context.fillText(`E-${String(definition.id).padStart(2,"0")}`,10,15);}
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=modelAnisotropy;
  armorTextures.set(definition.id,texture);return texture;
}

export function createModelContext(definition,elite=false){
  const group=new THREE.Group();group.userData.enemyDefinition=definition;
  const cloaked=definition.stats.style==="cloak";
  const makeMaterial=(color,emissive=.08,metalness=.4)=>new THREE.MeshStandardMaterial({color,roughness:.58,metalness,emissive:color,emissiveIntensity:emissive,transparent:cloaked,opacity:cloaked?.42:1});
  const bodyMaterial=makeMaterial(definition.stats.color,.12,.42);bodyMaterial.map=armorTexture(definition);
  const darkMaterial=makeMaterial(0x182126,.02,.65);
  const accentMaterial=makeMaterial(new THREE.Color(definition.stats.color).offsetHSL(.03,.05,.14),.18,.5);
  const glowMaterial=new THREE.MeshBasicMaterial({color:elite?0xffd35c:definition.stats.color,transparent:cloaked,opacity:cloaked?.5:1});
  const redGlow=new THREE.MeshBasicMaterial({color:elite?0xffd35c:0xff496c,transparent:cloaked,opacity:cloaked?.55:1});
  const parts={legs:[],arms:[],rotors:[],weaponRotors:[],weapons:[],rings:[],glows:[],jaws:[],repairAnchors:[],crawlerArmor:[],crawlerPistons:[],crawlerFeelers:[],crawlerDrills:[],crawlerLegSets:[],crawlerEyes:[],crawlerSmoke:[],crawlerSparks:[],body:null,head:null};
  const add=(geometry,material,scale,position,rotation=[0,0,0],name="body")=>{
    const mesh=new THREE.Mesh(geometry,material);mesh.scale.set(...scale);mesh.position.set(...position);mesh.rotation.set(...rotation);mesh.name=name;mesh.castShadow=false;
    mesh.userData.basePosition=mesh.position.clone();mesh.userData.baseRotation=mesh.rotation.clone();mesh.userData.baseScale=mesh.scale.clone();group.add(mesh);
    if(material===glowMaterial||material===redGlow)parts.glows.push(mesh);return mesh;
  };
  return {definition,elite,group,parts,bodyMaterial,darkMaterial,accentMaterial,glowMaterial,redGlow,makeMaterial,add,
    box:unitBoxGeometry,sphere:unitSphereGeometry,cylinder:unitCylinderGeometry,cone:unitConeGeometry,torus:unitTorusGeometry,capsule:unitCapsuleGeometry,diamond:unitDiamondGeometry,THREE};
}

export function buildHumanoid(ctx,{width=.72,height=1,shoulderArmor=false,helmetDark=false,titan=false}={}){
  const {add,parts,box,sphere,cylinder,bodyMaterial,darkMaterial,accentMaterial,glowMaterial,redGlow}=ctx;
  parts.body=add(box,bodyMaterial,[width,.75*height,.42],[0,1.02*height,0]);
  add(box,darkMaterial,[width*.78,.24*height,.47],[0,.75*height,-.01]);add(cylinder,darkMaterial,[.14,.2*height,.14],[0,1.49*height,0]);
  parts.head=add(box,accentMaterial,[.44,.38,.38],[0,1.66*height,0],[0,0,0],"head");add(box,redGlow,[.22,.055,.03],[0,1.67*height,.205],[0,0,0],"head");
  for(const side of [-1,1]){const leg=add(box,darkMaterial,[.22,.72*height,.25],[side*.22,.36*height,0]);const arm=add(box,bodyMaterial,[.2,.72*height,.22],[side*(width/2+.15),1.03*height,0]);parts.legs.push(leg);parts.arms.push(arm);add(box,accentMaterial,[.24,.3*height,.29],[side*.22,.44*height,.035]);add(box,accentMaterial,[.24,.31*height,.28],[side*(width/2+.15),.88*height,.025]);}
  if(shoulderArmor)for(const side of [-1,1])add(box,accentMaterial,[.42,.26,.52],[side*(width/2+.2),1.43*height,0]);
  add(box,darkMaterial,[.5,.16,.38],[0,.7,0]);add(box,accentMaterial,[.5,.38,.055],[0,1.16,.245]);add(sphere,glowMaterial,[.09,.09,.045],[0,1.2,.285]);
  for(const side of [-1,1]){add(sphere,darkMaterial,[.15,.15,.15],[side*.22,.69,0]);add(sphere,accentMaterial,[.14,.12,.15],[side*.22,.28,.03]);add(box,darkMaterial,[.28,.13,.42],[side*.22,.07,.1]);add(sphere,darkMaterial,[.14,.14,.14],[side*.48,1.3,0]);}
  add(box,helmetDark?darkMaterial:accentMaterial,[.5,.12,.42],[0,1.91,0]);add(box,darkMaterial,[.34,.12,.08],[0,1.55,.2],[.18,0,0],"head");
  for(const side of [-1,1]){add(cylinder,darkMaterial,[.105,.16,.105],[side*.22,.04,.1],[Math.PI/2,0,0]);add(box,accentMaterial,[.18,.3,.045],[side*.22,.4,.15],[-.08,0,0]);add(sphere,darkMaterial,[.13,.13,.13],[side*(titan?.67:.5),1.05,0]);add(box,accentMaterial,[.28,.16,.34],[side*(titan?.68:.51),1.37,0],[0,0,side*.12]);}
  add(box,darkMaterial,[.18,.16,.13],[.34,.65,-.24],[0,.2,0]);add(box,accentMaterial,[.18,.16,.13],[-.34,.65,-.24],[0,-.2,0]);
}

function batchEnemyStaticParts(ctx){
  const protectedObjs=new Set();
  const containers=[ctx.group];
  const seenContainers=new Set([ctx.group]);
  const walk=(value,key)=>{
    if(!value||typeof value!=="object"||key==="explosionPieces")return;
    if(value.isObject3D){
      if(value!==ctx.group){
        protectedObjs.add(value);
        if(!value.isMesh&&value.children.length>0&&!seenContainers.has(value)){
          seenContainers.add(value);
          containers.push(value);
        }
      }
      return;
    }
    if(Array.isArray(value)){
      for(let i=0;i<value.length;i+=1)walk(value[i],key);
      return;
    }
    for(const [k,v] of Object.entries(value))walk(v,k);
  };
  walk(ctx.parts,"");

  const glowRatPieces=ctx.parts.glowRat?.explosionPieces||null;
  for(let i=0;i<containers.length;i+=1){
    const container=containers[i];
    const skipRoots=new Set(protectedObjs);
    skipRoots.delete(container);
    batchStaticGroup(container,{
      skipRoots,
      sharedGeometries:SHARED_ENEMY_GEOS,
      shouldSkip:(mesh)=>Boolean(mesh.userData.crawlerDamageFx||mesh.userData.enemyVisualFx||mesh.children.length>0),
      getBucketTag:(mesh)=>mesh.name==="head"?"head":"body",
      onMerged:(mergedMesh,tag,srcMeshes)=>{
        mergedMesh.name=tag||"body";
        mergedMesh.castShadow=false;
        mergedMesh.userData.basePosition=mergedMesh.position.clone();
        mergedMesh.userData.baseRotation=mergedMesh.rotation.clone();
        mergedMesh.userData.baseScale=mergedMesh.scale.clone();
        if(glowRatPieces&&srcMeshes.length>0){
          const srcSet=new Set(srcMeshes);
          let firstRemoved=null;
          for(let j=glowRatPieces.length-1;j>=0;j-=1){
            if(srcSet.has(glowRatPieces[j])){
              if(!firstRemoved)firstRemoved=glowRatPieces[j];
              glowRatPieces.splice(j,1);
            }
          }
          if(firstRemoved&&firstRemoved.userData.glowRatExplosionDirection){
            mergedMesh.userData.glowRatExplosionDirection=firstRemoved.userData.glowRatExplosionDirection;
            mergedMesh.userData.glowRatExplosionSpeed=firstRemoved.userData.glowRatExplosionSpeed;
            mergedMesh.userData.glowRatExplosionSpin=firstRemoved.userData.glowRatExplosionSpin;
            glowRatPieces.push(mergedMesh);
          }
        }
      },
    });
  }
}

export function finishModel(ctx){
  if(ctx.elite){const ring=ctx.add(ctx.torus,new THREE.MeshBasicMaterial({color:0xffd35c}),[1.25,1.25,1.25],[0,2.05,0],[Math.PI/2,0,0]);ctx.parts.rings.push(ring);}
  batchEnemyStaticParts(ctx);
  const addRepairAnchor=(parent,position,name)=>{
    const anchor=new THREE.Object3D();anchor.name=name;anchor.position.set(...position);parent.add(anchor);ctx.parts.repairAnchors.push(anchor);
  };
  const body=ctx.parts.body||ctx.group,head=ctx.parts.head||body;
  if(ctx.definition.id===1){
    // The crawler's front anchors follow its articulated head rig; the rear
    // anchors follow the unified chassis rig during stunned/death poses.
    addRepairAnchor(head,[-.16,.02,.18],"repair-head-left");
    addRepairAnchor(head,[.16,.02,.18],"repair-head-right");
    addRepairAnchor(body,[-.24,.22,-.12],"repair-core-left");
    addRepairAnchor(body,[.24,.22,-.12],"repair-core-right");
  }else{
    // Normalized local positions inherit every model-specific scale, rotation,
    // flying offset and stunned transform from their actual body parts.
    addRepairAnchor(head,[-.15,.04,.18],"repair-head-left");
    addRepairAnchor(head,[.15,.04,.18],"repair-head-right");
    addRepairAnchor(body,[-.18,.12,.18],"repair-core-left");
    addRepairAnchor(body,[.18,-.12,.18],"repair-core-right");
  }
  return {group:ctx.group,bodyMaterial:ctx.bodyMaterial,parts:ctx.parts,flying:ctx.definition.model.flying};
}
