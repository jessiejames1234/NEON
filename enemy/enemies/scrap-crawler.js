import {defineEnemy} from "../define-enemy.js";
import {alignCrawlerSegment} from "../model-utils.js";

function buildModel(ctx){
  const {add,group,parts,box,sphere,cylinder,cone,torus,capsule,bodyMaterial,darkMaterial,accentMaterial,glowMaterial,redGlow,makeMaterial,THREE}=ctx;
  // High-contrast orbital industrial palette so the crawler pops sharply against the blue-teal deck.
  const oxidized=makeMaterial(0x3a434d,.05,.72),steel=makeMaterial(0x8c9aa6,.04,.84),rust=makeMaterial(0x9a4b1f,.08,.58),brass=makeMaterial(0xd99b26,.12,.78),rubber=makeMaterial(0x0b0f13,.01,.22),warning=makeMaterial(0xe58a1c,.16,.52);
  const heatCore=new THREE.MeshBasicMaterial({color:0xff5a26});
  const opticRed=new THREE.MeshBasicMaterial({color:0xff2a3c});
  bodyMaterial.color.setHex(0x282e36);bodyMaterial.emissive.setHex(0x1a0b05);bodyMaterial.metalness=.78;bodyMaterial.roughness=.38;
  accentMaterial.color.setHex(0x616c78);accentMaterial.emissive.setHex(0x1c1410);accentMaterial.metalness=.82;accentMaterial.roughness=.32;

  // Low armored predator chassis with tight salvage silhouette.
  parts.body=add(capsule,darkMaterial,[.72,.5,1.2],[0,.38,-.08],[Math.PI/2,0,0]);
  add(capsule,bodyMaterial,[.64,.43,1.08],[0,.43,-.07],[Math.PI/2,0,0]);
  add(box,rubber,[.56,.11,.86],[0,.19,-.07]);
  add(box,oxidized,[.66,.105,.82],[0,.545,-.08]);

  // Interlocking sloped dorsal carapace plates with glowing recessed spine vents.
  const dorsalPlates=[
    {scale:[.52,.08,.27],position:[0,.665,-.42],rotation:[-.09,0,0],material:warning},
    {scale:[.62,.095,.3],position:[0,.7,-.1],rotation:[.015,0,0],material:bodyMaterial},
    {scale:[.54,.082,.25],position:[0,.67,.22],rotation:[.09,0,0],material:accentMaterial},
  ];
  dorsalPlates.forEach((plate,index)=>{const armor=add(box,plate.material,plate.scale,plate.position,plate.rotation);armor.userData.crawlerPlateIndex=index;parts.crawlerArmor.push(armor);});
  add(box,rubber,[.22,.038,.74],[0,.745,-.09]);
  for(const z of [-.38,-.1,.18]){
    add(box,heatCore,[.15,.022,.038],[0,.768,z]);
    add(box,steel,[.2,.018,.014],[0,.778,z+.024]);
    for(const x of [-.25,.25])add(sphere,brass,[.026,.02,.026],[x,.735,z]);
  }
  // Dorsal aggression spines framing the rear carapace.
  for(const side of [-1,1]){
    add(cone,steel,[.035,.16,.035],[side*.22,.79,-.36],[-.42,0,-side*.16]);
    add(cone,warning,[.03,.13,.03],[side*.25,.76,-.14],[-.26,0,-side*.22]);
  }

  // Armored hip housings, warning flank strips, and hydraulic rams.
  for(const side of [-1,1]){
    const frontPod=add(box,warning,[.13,.26,.34],[side*.5,.43,.24],[0,side*.04,side*.05]);
    const rearPod=add(box,side<0?rust:oxidized,[.12,.25,.31],[side*.49,.42,-.36],[0,-side*.035,-side*.045]);
    parts.crawlerArmor.push(frontPod,rearPod);
    add(box,heatCore,[.018,.05,.24],[side*.566,.46,.24],[0,side*.04,0]);
    add(box,rubber,[.14,.12,.2],[side*.5,.285,-.08]);
    const piston=add(cylinder,brass,[.036,.32,.036],[side*.52,.28,-.08],[Math.PI/2,0,0]);piston.userData.crawlerSide=side;parts.crawlerPistons.push(piston);
  }

  // Sharper armored sensor head with bright 5-optic crimson visor and inner heat core.
  parts.head=add(sphere,oxidized,[.5,.3,.42],[0,.42,.6],[-.08,0,0],"head");
  add(box,darkMaterial,[.5,.135,.27],[0,.31,.68],[.08,0,0],"head");
  add(box,rubber,[.43,.085,.05],[0,.435,.8],[-.04,0,0],"head");
  for(const x of [-.16,-.08,0,.08,.16]){
    const eye=add(sphere,opticRed,[x===0?.046:.036,x===0?.05:.038,.028],[x,.438,.832],[0,0,0],"head");
    parts.crawlerEyes.push(eye);
  }
  // Glowing thermal mandible core between the twin drills
  add(sphere,heatCore,[.085,.06,.06],[0,.29,.84],[0,0,0],"head");
  add(box,brass,[.15,.05,.055],[0,.35,.82],[.08,0,0],"head");
  for(const side of [-1,1]){
    add(box,warning,[.1,.11,.24],[side*.32,.38,.63],[0,0,side*.09],"head");
    const feeler=add(cylinder,steel,[.018,.34,.018],[side*.19,.69,.66],[.72,0,side*.24],"head");feeler.userData.crawlerSide=side;parts.crawlerFeelers.push(feeler);
    add(sphere,opticRed,[.024,.024,.024],[side*.22,.82,.77],[0,0,0],"head");

    // Bolder twin powered drill mandibles with tungsten steel & amber collars.
    const jawRoot=add(box,side<0?rust:warning,[.095,.092,.28],[side*.175,.26,.91],[.025,side*.12,side*.065],"head");
    const drill=add(cone,steel,[.12,.44,.12],[side*.12,.24,1.2],[Math.PI/2,0,side*.1],"head");
    const tip=add(cone,heatCore,[.072,.14,.072],[side*.12,.24,1.46],[Math.PI/2,0,side*.1],"head");
    for(const jaw of [jawRoot,drill,tip]){jaw.userData.crawlerSide=side;parts.jaws.push(jaw);}
    add(torus,brass,[.165,.165,.165],[side*.12,.24,1.0],[Math.PI/2,0,0],"head");
    for(let toothIndex=0;toothIndex<4;toothIndex+=1){
      const angle=toothIndex*Math.PI*.5+(side>0?Math.PI*.25:0),radius=.082,z=1.06+toothIndex*.1;
      const tooth=add(box,toothIndex%2===0?brass:warning,[.022,.046,.042],[side*.12+Math.cos(angle)*radius,.24+Math.sin(angle)*radius,z],[0,0,angle],"head");
      tooth.userData.crawlerSide=side;tooth.userData.drillPhase=angle;tooth.userData.drillRadius=radius;tooth.userData.drillCenterX=side*.12;tooth.userData.drillCenterY=.24;parts.crawlerDrills.push(tooth);
    }
  }

  // One real head rig keeps the shell, visor, eyes, antennae and tools together.
  const headPivot=new THREE.Vector3(0,.4,.61),headRig=new THREE.Group();headRig.name="crawler-head-rig";headRig.position.copy(headPivot);headRig.userData.basePosition=headRig.position.clone();headRig.userData.baseRotation=headRig.rotation.clone();headRig.userData.baseScale=headRig.scale.clone();
  const headChildren=group.children.filter((child)=>child.name==="head");
  for(const child of headChildren){group.remove(child);child.position.sub(headPivot);child.userData.basePosition.copy(child.position);headRig.add(child);}
  for(const tooth of parts.crawlerDrills){tooth.userData.drillCenterX-=headPivot.x;tooth.userData.drillCenterY-=headPivot.y;}
  group.add(headRig);parts.head=headRig;

  // Hidden reusable malfunction rig for stunned and death effects.
  const smokeOrigins=[[-.26,.55,-.28],[.22,.48,-.04],[-.08,.58,.22],[.28,.52,.32]];
  smokeOrigins.forEach((origin,index)=>{const smokeMaterial=new THREE.MeshBasicMaterial({color:index%2?0x1f2428:0x0b0f12,transparent:true,opacity:0,depthWrite:false});const puff=add(sphere,smokeMaterial,[.16,.12,.16],origin);puff.visible=false;puff.userData.crawlerDamageFx=true;puff.userData.fxPhase=index*.23;parts.crawlerSmoke.push(puff);});
  const sparkOrigins=[[-.3,.58,-.08],[.31,.47,.18],[-.13,.66,.3],[.17,.62,-.35],[0,.5,.46],[.34,.34,-.18]];
  sparkOrigins.forEach((origin,index)=>{const sparkMaterial=new THREE.MeshBasicMaterial({color:index%2?0xffa042:0xffea9a,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});const spark=add(box,sparkMaterial,[.02,.12,.02],origin,[index*.7,0,index*1.1]);spark.visible=false;spark.userData.crawlerDamageFx=true;spark.userData.fxPhase=index*.71;parts.crawlerSparks.push(spark);});

  // Six wide articulated legs with armored knees and ground-gripping claws.
  const rows=[{z:.35,sweep:.16,reach:.78},{z:-.02,sweep:0,reach:.85},{z:-.39,sweep:-.16,reach:.77}];
  for(const side of [-1,1])rows.forEach((row,rowIndex)=>{
    const hip=new THREE.Vector3(side*.4,.34,row.z),knee=new THREE.Vector3(side*.64,.22,row.z+row.sweep),ankle=new THREE.Vector3(side*row.reach,.055,row.z+row.sweep*1.75);
    const upper=add(cylinder,steel,[1,1,1],[0,0,0]),joint=add(sphere,rowIndex===1?warning:brass,[.1,.092,.1],knee.toArray()),lower=add(cylinder,oxidized,[1,1,1],[0,0,0]);
    const foot=add(capsule,rubber,[.2,.065,.23],[side*(row.reach+.068),.035,ankle.z+.04],[0,side*Math.PI/2,-row.sweep*.65]);
    alignCrawlerSegment(upper,hip,knee,.062);alignCrawlerSegment(lower,knee,ankle,.054);
    for(const segment of [upper,lower]){segment.userData.basePosition.copy(segment.position);segment.userData.baseRotation.copy(segment.rotation);segment.userData.baseScale.copy(segment.scale);}
    parts.crawlerLegSets.push({side,rowIndex,upper,joint,lower,foot,hip:hip.clone(),knee:knee.clone(),ankle:ankle.clone()});parts.legs.push(upper,joint,lower,foot);
  });

  // Rear excavation turbine reactor core, dual exhaust stacks, and status lamp.
  add(box,darkMaterial,[.42,.27,.24],[0,.39,-.69]);
  add(torus,warning,[.26,.26,.26],[0,.4,-.83],[Math.PI/2,0,0]);
  add(sphere,heatCore,[.15,.15,.09],[0,.4,-.855]);
  for(const side of [-1,1]){add(cylinder,steel,[.06,.28,.06],[side*.28,.71,-.48],[0,0,-side*.08]);add(torus,heatCore,[.074,.074,.074],[side*.28,.85,-.495],[Math.PI/2,0,0]);}
  add(box,opticRed,[.12,.03,.04],[0,.275,-.82]);
}
const motor={filterType:"lowpass",filterFrequency:620,q:1.35,vibratoRate:8.2,vibratoDepth:5.5};
const strainedMotor={filterType:"lowpass",filterFrequency:880,q:1.6,vibratoRate:13,vibratoDepth:11,vibratoWave:"triangle"};
const metal={filterType:"bandpass",filterFrequency:1380,q:3.2,attack:.002};
const heavyMetal={filterType:"bandpass",filterFrequency:720,q:2.4,attack:.002};
const grit={filterType:"bandpass",filterFrequency:1050,q:.9};
const dirt={filterType:"lowpass",filterFrequency:540,q:.8};
const sparks={filterType:"highpass",filterFrequency:1850,q:1.5};

function signature({attack,death,idle,level,base,tone,noise}){
  if(death){crawlerSoundEvents.death(level,{tone,noise});return;}
  if(idle){crawlerSoundEvents.idle(level,{tone,noise});return;}
  if(attack){crawlerSoundEvents.attack(level,{tone,noise});return;}
  crawlerSoundEvents.hurt(level,{tone,noise});
}

const crawlerSoundEvents={
  spawn(volume,{tone,noise}){
    tone(39,.42,volume*.72,"triangle",2.85,0,motor);
    tone(78,.31,volume*.5,"sawtooth",1.65,.07,strainedMotor);
    noise(.11,volume*.42,.08,heavyMetal);
    tone(317,.045,volume*.54,"triangle",.48,.22,metal);
    tone(521,.028,volume*.34,"sine",.72,.31,{filterType:"bandpass",filterFrequency:2100,q:4,attack:.002});
  },
  idle(volume,{tone,noise}){
    tone(54,.36,volume*.43,"sawtooth",1.07,0,motor);
    tone(109,.22,volume*.22,"triangle",.94,.035,{...motor,vibratoRate:5.4,vibratoDepth:3});
    noise(.045,volume*.18,.105,grit);
    tone(287,.038,volume*.37,"triangle",.52,.14,metal);
    tone(173,.05,volume*.25,"square",1.28,.245,{filterType:"bandpass",filterFrequency:1180,q:2.7,attack:.002});
  },
  step(volume,{tone,noise}){
    tone(41,.085,volume*.66,"triangle",.48,0,{filterType:"lowpass",filterFrequency:240,q:1.2,attack:.002});
    noise(.047,volume*.53,.004,heavyMetal);
    tone(293,.032,volume*.35,"triangle",.43,.016,metal);
  },
  attack(volume,{tone,noise}){
    tone(57,.24,volume*.72,"sawtooth",4.8,0,strainedMotor);
    tone(114,.2,volume*.4,"square",2.65,.025,{...strainedMotor,filterFrequency:1250,vibratoRate:22,vibratoDepth:18});
    noise(.18,volume*.76,.035,grit);
    tone(337,.055,volume*.58,"triangle",.31,.13,metal);
    tone(49,.17,volume*.84,"triangle",.38,.19,{filterType:"lowpass",filterFrequency:260,q:1.4,attack:.002});
    noise(.07,volume*.56,.205,heavyMetal);
  },
  hurt(volume,{tone,noise}){
    noise(.105,volume*.76,0,sparks);
    tone(428,.075,volume*.72,"sawtooth",.19,0,{filterType:"bandpass",filterFrequency:1800,q:2.5,attack:.002,vibratoRate:31,vibratoDepth:24});
    tone(69,.18,volume*.68,"triangle",.42,.028,{filterType:"lowpass",filterFrequency:310,q:1.4,attack:.002});
    tone(817,.024,volume*.38,"square",.36,.082,{filterType:"highpass",filterFrequency:1550,q:2.2,attack:.001});
  },
  stunned(volume,{tone,noise}){
    tone(66,.34,volume*.53,"sawtooth",.76,0,{...strainedMotor,vibratoRate:17,vibratoDepth:15});
    noise(.22,volume*.46,0,sparks);
    [0,.067,.154,.263].forEach((delay,index)=>{
      tone(index%2?693:421,.027,volume*(.5-index*.055),"square",.24,delay,{filterType:"highpass",filterFrequency:1600,q:2.8,attack:.001});
      if(index===1||index===3)noise(.026,volume*.32,delay,sparks);
    });
  },
  death(volume,{tone,noise}){
    tone(104,.34,volume,"sawtooth",.19,0,{...strainedMotor,vibratoRate:19,vibratoDepth:14});
    noise(.32,volume*.88,.015,heavyMetal);
    tone(47,.72,volume*.84,"triangle",.22,.12,{filterType:"lowpass",filterFrequency:250,q:1.5,attack:.004});
    [
      [.07,311,1,.6],[.18,197,.42,.54],[.32,433,.3,.43],[.49,151,.24,.36],
    ].forEach(([delay,frequency,endRatio,level])=>{
      tone(frequency,.065,volume*level,"triangle",endRatio,delay,metal);
      noise(.052,volume*level*.8,delay,grit);
    });
    tone(29,.16,volume*.58,"square",.7,.64,{filterType:"lowpass",filterFrequency:180,q:1.2,attack:.002});
  },
};
function burrowSound(phase,volume,{tone,noise}){
  if(phase==="enter"){
    tone(132,.9,volume*.88,"sawtooth",.24,0,{...strainedMotor,vibratoRate:24,vibratoDepth:21});
    tone(49,.96,volume*.74,"triangle",.57,.025,{filterType:"lowpass",filterFrequency:310,q:1.3,attack:.01});
    noise(.82,volume*.76,0,dirt);noise(.42,volume*.42,.12,grit);
    [0,.115,.235,.365,.505,.66,.82].forEach((delay,index)=>tone(118+index*9,.042,volume*(.46+index*.035),index%2?"square":"triangle",.38,delay,heavyMetal));
  }else if(phase==="travel"){
    tone(43,.24,volume*.76,"triangle",.82,0,{filterType:"lowpass",filterFrequency:230,q:1.2,vibratoRate:12,vibratoDepth:3});
    tone(91,.1,volume*.34,"sawtooth",.68,.018,{...motor,filterFrequency:460,vibratoRate:21,vibratoDepth:8});
    noise(.19,volume*.5,0,dirt);noise(.075,volume*.28,.025,grit);
  }else{
    tone(38,.78,volume*.92,"sawtooth",5.2,0,{...strainedMotor,vibratoRate:20,vibratoDepth:17});
    noise(.52,volume*.9,0,dirt);noise(.28,volume*.58,.1,grit);
    tone(52,.22,volume*.9,"triangle",.31,.05,{filterType:"lowpass",filterFrequency:270,q:1.5,attack:.003});
    [0,.085,.18,.29,.425,.58,.75].forEach((delay,index)=>tone(97+index*41,.058,volume*(.52+index*.03),index<3?"square":"triangle",1.35,delay,index<3?heavyMetal:metal));
  }
}

export default defineEnemy({
  id:1,name:"Scrap Crawler",slug:"scrap-crawler",
  stats:{health:55,damage:5,speed:2.5,range:1.2,cooldown:1.1,color:0x7e8c82,scale:0.65,style:"melee"},
model:{build:buildModel,builder:"scrap-crawler",flying:false,surface:"metal",hazardArmor:false},
  sound:{base:92,wave:"square",attack:1.15,recipe:"scrape",signature,events:crawlerSoundEvents,burrow:burrowSound},
  animations:{idleDuration:3,locomotion:"walk",locomotionDuration:2.4,attackDuration:3.2,skillDuration:4,skillMotion:"burrow",stunnedDuration:2.2,deathDuration:2.4,vanishDuration:1},
skill:{name:"Burrow",handler:"scrapBurrow",cooldown:5,minDistance:4,maxRange:9,requiresLineOfSight:true,color:0xd8883b,targetDistance:10,projectile:false,indicator:{type:"damage",radius:.42,anchor:"origin"}},
});
