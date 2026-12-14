import {defineEnemy} from "../define-enemy.js";

function buildModel(ctx){
  const {add,parts,box,sphere,cylinder,cone,torus,diamond,bodyMaterial,darkMaterial,accentMaterial,glowMaterial,redGlow,makeMaterial,THREE}=ctx;
  // Final Boss palette: obsidian titanium, burnished gold trim, crimson plasma, white-hot singularity core.
  const obsidian=makeMaterial(0x141821,.08,.86);
  const titanium=makeMaterial(0x3a4352,.05,.9);
  const gold=makeMaterial(0xd99e26,.18,.94);
  const whiteCore=new THREE.MeshBasicMaterial({color:0xfff0f5});
  const plasmaRed=new THREE.MeshBasicMaterial({color:0xff2855});
  const plasmaMagenta=new THREE.MeshBasicMaterial({color:0xff4fa3});
  const plasmaAmber=new THREE.MeshBasicMaterial({color:0xff9c38});
  const auraMat=new THREE.MeshBasicMaterial({
    color:0xff2855,
    transparent:true,
    opacity:.22,
    depthWrite:false,
    blending:THREE.AdditiveBlending,
  });

  bodyMaterial.color.setHex(0x1c212c);
  bodyMaterial.emissive.setHex(0x3d0919);
  bodyMaterial.metalness=.88;
  bodyMaterial.roughness=.26;
  accentMaterial.color.setHex(0xd99e26);
  accentMaterial.emissive.setHex(0x3d2200);
  accentMaterial.metalness=.92;
  accentMaterial.roughness=.22;

  const cy=1.42;

  // --- Central Singularity Reactor & Armored Containment Iris ---
  parts.body=add(sphere,obsidian,[1.02,1.02,1.02],[0,cy,0]);
  // Inner glowing plasma star + white-hot core + crimson diamond eye
  add(sphere,auraMat,[1.28,1.28,1.28],[0,cy,0]);
  add(sphere,whiteCore,[.46,.46,.46],[0,cy,0],[0,0,0],"head");
  add(diamond,plasmaRed,[.78,.78,.78],[0,cy,0],[0,0,0],"head");
  add(sphere,glowMaterial,[.58,.58,.58],[0,cy,0],[0,0,0],"head");

  // Front armored cyclops iris / weapon eye aimed toward the player
  add(torus,gold,[.52,.52,.52],[0,cy,.88],[0,0,0],"head");
  add(torus,plasmaRed,[.42,.42,.42],[0,cy,.93],[0,0,0],"head");
  add(sphere,whiteCore,[.2,.2,.14],[0,cy,.98],[0,0,0],"head");
  for(const side of [-1,1]){
    add(box,titanium,[.18,.08,.24],[side*.48,cy,.84],[0,side*.24,0],"head");
    add(box,plasmaRed,[.12,.025,.05],[side*.38,cy+.16,.95],[0,0,-side*.32],"head");
    add(box,plasmaRed,[.12,.025,.05],[side*.38,cy-.16,.95],[0,0,side*.32],"head");
  }

  // Vertical plasma containment spine column + top crown spire & lower emitter
  add(cylinder,titanium,[.24,2.85,.24],[0,cy,0]);
  add(cylinder,plasmaRed,[.11,3.15,.11],[0,cy,0]);
  for(const yOff of [-1.05,-.62,.62,1.05]){
    add(torus,gold,[.34,.34,.34],[0,cy+yOff,0],[Math.PI/2,0,0]);
    add(torus,plasmaMagenta,[.26,.26,.26],[0,cy+yOff,0],[Math.PI/2,0,0]);
  }
  // Upper crowned obelisk tip
  add(cone,obsidian,[.38,.78,.38],[0,cy+1.65,0]);
  add(cone,plasmaRed,[.16,.55,.16],[0,cy+1.98,0]);
  add(diamond,gold,[.24,.24,.24],[0,cy+2.28,0]);
  // Lower downward gravity emitter cone
  add(cone,darkMaterial,[.58,.72,.58],[0,cy-1.45,0],[Math.PI,0,0]);
  add(torus,plasmaRed,[.48,.48,.48],[0,cy-1.58,0],[Math.PI/2,0,0]);
  add(sphere,plasmaAmber,[.2,.2,.2],[0,cy-1.68,0]);

  // --- 6 Radial Cathedral Armor Fins / Heavy Containment Blades ---
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    const sx=Math.sin(a),sz=Math.cos(a);
    add(box,obsidian,[.22,1.25,.58],[sx*1.12,cy+Math.cos(a*2)*.14,sz*1.12],[0,a,0]);
    add(box,gold,[.07,1.18,.12],[sx*1.36,cy+Math.cos(a*2)*.14,sz*1.36],[0,a,0]);
    add(box,plasmaRed,[.04,.82,.05],[sx*1.41,cy+Math.cos(a*2)*.14,sz*1.41],[0,a,0]);
    // Swept upper & lower fin spikes
    add(cone,titanium,[.18,.92,.18],[sx*1.32,cy+.72,sz*1.32],[sz*.6,0,-sx*.6]);
    add(cone,i%2===0?gold:obsidian,[.14,.74,.14],[sx*1.28,cy-.66,sz*1.28],[-sz*.65,0,sx*.65]);
  }

  // --- 4 Multi-Axis Interlocking Gyro-Cage Rings (animated by parts.rings) ---
  parts.rings.push(add(torus,obsidian,[1.72,1.72,1.72],[0,cy,0],[Math.PI/2,0,0]));
  parts.rings.push(add(torus,gold,[1.98,1.98,1.98],[0,cy,0],[Math.PI*.18,Math.PI*.24,Math.PI/2]));
  parts.rings.push(add(torus,plasmaRed,[2.26,2.26,2.26],[0,cy,0],[Math.PI*.32,Math.PI/2,0]));
  parts.rings.push(add(torus,plasmaMagenta,[1.46,1.46,1.46],[0,cy,0],[Math.PI/4,-Math.PI/4,0]));

  // --- 8 Orbiting Autonomous Weapon Pylons (animated by parts.rotors) ---
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    const rx=Math.sin(a)*1.95;
    const ry=cy+Math.sin(a*2)*.42;
    const rz=Math.cos(a)*1.95;
    parts.rotors.push(add(diamond,i%2===0?gold:plasmaRed,[.22,.34,.22],[rx,ry,rz]));
    add(cone,obsidian,[.11,.36,.11],[Math.sin(a)*2.15,ry,Math.cos(a)*2.15],[Math.cos(a)*Math.PI/2,0,-Math.sin(a)*Math.PI/2]);
    add(sphere,whiteCore,[.06,.06,.06],[Math.sin(a)*2.32,ry,Math.cos(a)*2.32]);
  }

  // Subtle crimson boss core crown glow behind head
  add(diamond,redGlow,[.68,.68,.68],[0,cy,0],[0,0,0],"head");
}

function signature({level,base,tone,noise}){
  // Cinematic deep sub-bass boss horn + harmonic dread chord + metallic surge
  [1,1.25,1.5,2.0].forEach((ratio,index)=>
    tone(base*ratio,.58-index*.07,level*(1.05-index*.17),index%2===0?"sawtooth":"triangle",.42,index*.045)
  );
  tone(base*.5,.72,level*.85,"sine",.32,.02);
  noise(.34,level*.78,.06);
}

export default defineEnemy({
  id:20,name:"The Outpost Core",slug:"the-outpost-core",
  stats:{health:1200,damage:60,speed:0.85,range:18,cooldown:1.35,color:0xff3f68,scale:2,style:"boss"},
model:{build:buildModel,builder:"the-outpost-core",flying:true,surface:"metal",hazardArmor:true},
  sound:{base:38,wave:"sawtooth",attack:2.2,recipe:"core",signature},
  animations:{idleDuration:3,locomotion:"hover",locomotionDuration:2.4,attackDuration:2.2,skillDuration:3,skillMotion:"core",stunnedDuration:2.2,deathDuration:2.4},
skill:{name:"Core Protocol",handler:"coreProtocol",cooldown:7,maxRange:16,requiresLineOfSight:true,color:0xff2f68,targetDistance:10,projectile:false,indicator:{type:"damage",radius:7,anchor:"target"}},
});
