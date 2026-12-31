import * as THREE from "three";
import {
  alignCrawlerSegment,
  solveTwoBoneLegIK,
  solveHumanoidLeftArmIK,
  orientLegSegment,
  crawlerAnimatedHip,
  crawlerAnimatedKnee,
  crawlerAnimatedAnkle,
} from "./model-utils.js";

const _crawlerLegPole = new THREE.Vector3();

let enemyEffectQuality=1;
export function setEnemyEffectQuality(value){enemyEffectQuality=THREE.MathUtils.clamp(Number(value)||0,.1,1);}

function resetPart(part){
  if(part.userData.basePosition)part.position.copy(part.userData.basePosition);
  if(part.userData.baseRotation)part.rotation.copy(part.userData.baseRotation);
  if(part.userData.baseScale)part.scale.copy(part.userData.baseScale);
}

export function applyCrawlerMalfunctionEffects(actor,elapsed,intensity=0,death=false,fade=1){
  const active=intensity>.001&&fade>.001;
  actor.parts.crawlerSmoke.forEach((puff,index)=>{
    if(!active||index>=Math.ceil(actor.parts.crawlerSmoke.length*enemyEffectQuality)){puff.visible=false;return;}
    const phase=puff.userData.fxPhase||0,cycle=(elapsed*(death?.68:.48)+phase)%1,spread=(death?1.35:1)*intensity;
    puff.visible=true;puff.position.copy(puff.userData.basePosition);puff.position.x+=Math.sin(elapsed*1.7+index)*.07*spread;puff.position.y+=cycle*(death?.48:.34);puff.position.z+=Math.cos(elapsed*1.3+index)*.045*spread;
    puff.scale.copy(puff.userData.baseScale).multiplyScalar((.55+cycle*1.35)*spread);puff.material.opacity=Math.pow(1-cycle,1.45)*(death?.42:.3)*intensity*fade;
  });
  actor.parts.crawlerSparks.forEach((spark,index)=>{
    if(!active||index>=Math.ceil(actor.parts.crawlerSparks.length*enemyEffectQuality)){spark.visible=false;return;}
    const phase=spark.userData.fxPhase||0,burst=Math.sin(elapsed*(death?39:31)+phase),on=burst>.18;
    spark.visible=on;spark.position.copy(spark.userData.basePosition);spark.position.x+=Math.sin(elapsed*23+index)*.045*intensity;spark.position.y+=Math.cos(elapsed*19+index)*.035*intensity;
    spark.rotation.copy(spark.userData.baseRotation);spark.rotation.x+=elapsed*(8+index);spark.rotation.z+=Math.sin(elapsed*17+phase)*1.1;spark.scale.copy(spark.userData.baseScale);spark.scale.y*=.45+Math.max(0,burst)*(death?2.3:1.65);spark.material.opacity=Math.min(1,(on?.92:0)*intensity*fade);
  });
  actor.parts.crawlerEyes.forEach((eye,index)=>{
    if(death){
      eye.visible=fade>.001;
      eye.material.transparent=true;
      eye.material.opacity=(eye.userData.baseOpacity??1)*fade;
      eye.scale.copy(eye.userData.baseScale).multiplyScalar(.72+.28*fade);
      return;
    }
    eye.visible=!active||Math.sin(elapsed*22+index*.7)>-.78;
    if(active)eye.scale.copy(eye.userData.baseScale).multiplyScalar(.82+Math.max(0,Math.sin(elapsed*18+index))*.28);
  });
}

function applyBrokenDroneBodyFailureEffects(actor,elapsed,intensity=0,death=false,fade=1){
  const rig=actor.parts.brokenDrone,active=intensity>.001&&fade>.001;
  if(!rig)return;
  rig.failureSmoke?.forEach((puff,index)=>{
    if(!active||index>=Math.ceil(rig.failureSmoke.length*enemyEffectQuality)){puff.visible=false;return;}
    const phase=puff.userData.fxPhase||0,cycle=(elapsed*(death?.82:.62)+phase)%1;
    puff.visible=true;puff.position.copy(puff.userData.basePosition);
    puff.position.x+=Math.sin(elapsed*2.1+index)*.09*intensity;
    puff.position.y+=cycle*(death?.6:.43)*intensity;
    puff.position.z+=Math.cos(elapsed*1.7+index)*.065*intensity;
    puff.scale.copy(puff.userData.baseScale).multiplyScalar((.48+cycle*1.65)*intensity);
    puff.material.opacity=Math.min(.62,Math.pow(1-cycle,1.35)*(death?.5:.38)*intensity*fade);
  });
  rig.failureSparks?.forEach((spark,index)=>{
    if(!active||index>=Math.ceil(rig.failureSparks.length*enemyEffectQuality)){spark.visible=false;return;}
    const phase=spark.userData.fxPhase||0,burst=Math.sin(elapsed*(death?44:35)+phase),on=burst>-.02;
    spark.visible=on;spark.position.copy(spark.userData.basePosition);
    spark.position.x+=Math.sin(elapsed*29+index)*.065*intensity;
    spark.position.y+=Math.cos(elapsed*23+index)*.052*intensity;
    spark.position.z+=Math.sin(elapsed*19+index*1.4)*.045*intensity;
    spark.rotation.copy(spark.userData.baseRotation);spark.rotation.x+=elapsed*(11+index*.4);spark.rotation.z+=Math.sin(elapsed*21+phase)*1.4;
    spark.scale.copy(spark.userData.baseScale);spark.scale.y*=.38+Math.max(0,burst)*(death?3.1:2.25);
    spark.material.opacity=Math.min(1,(on?.95:0)*intensity*fade);
  });
}

function _solveCrawlerLeg(leg, chassisRig, anklePos, archUp = 1.0, archOut = 0.42, footPitch = 0, footRoll = 0) {
  if (leg.hipLocal && chassisRig) {
    crawlerAnimatedHip.copy(leg.hipLocal).applyQuaternion(chassisRig.quaternion).add(chassisRig.position);
  } else {
    crawlerAnimatedHip.copy(leg.hip);
  }
  crawlerAnimatedAnkle.copy(anklePos);
  if (leg.len1 && leg.len2) {
    solveTwoBoneLegIK(crawlerAnimatedHip, crawlerAnimatedAnkle, leg.side, leg.len1, leg.len2, crawlerAnimatedKnee, _crawlerLegPole, archUp, archOut);
    if (leg.hipBall) leg.hipBall.position.copy(crawlerAnimatedHip);
    orientLegSegment(leg.upper, crawlerAnimatedHip, crawlerAnimatedKnee, _crawlerLegPole, leg.len1);
    orientLegSegment(leg.lower, crawlerAnimatedKnee, crawlerAnimatedAnkle, _crawlerLegPole, leg.len2);
    leg.joint.position.copy(crawlerAnimatedKnee);
    leg.joint.quaternion.copy(leg.upper.quaternion);
    leg.foot.position.copy(crawlerAnimatedAnkle);
    leg.foot.rotation.copy(leg.foot.userData.baseRotation);
    leg.foot.rotation.x += footPitch;
    leg.foot.rotation.z += footRoll;
  } else {
    alignCrawlerSegment(leg.upper, crawlerAnimatedHip, crawlerAnimatedKnee, .055);
    alignCrawlerSegment(leg.lower, crawlerAnimatedKnee, crawlerAnimatedAnkle, .048);
    leg.joint.position.copy(crawlerAnimatedKnee);
    leg.foot.position.copy(crawlerAnimatedAnkle);
  }
}

function animateCrawler(actor,elapsed,movementAmount,walkPhase,attackStrength){
  const previousElapsed=actor.crawlerPoseElapsed,poseDelta=previousElapsed===undefined||elapsed<previousElapsed?1/60:THREE.MathUtils.clamp(elapsed-previousElapsed,1/240,.1);
  actor.crawlerPoseElapsed=elapsed;
  actor.crawlerMovementBlend=THREE.MathUtils.damp(actor.crawlerMovementBlend??0,movementAmount,10,poseDelta);
  movementAmount=actor.crawlerMovementBlend;
  const seed=actor.seed||0;
  const bite=THREE.MathUtils.clamp(attackStrength,0,1);
  const strike=THREE.MathUtils.smootherstep(bite,.04,.75);
  const snapPulse=Math.sin(bite*Math.PI);
  const stride=Math.sin(walkPhase*2)*movementAmount;
  const stepWave=Math.sin(walkPhase)*movementAmount;
  const idleBlend=1-movementAmount;
  const engineIdle=Math.sin(elapsed*6.2+seed);
  const rig=actor.parts.scrapCrawler;
  const chassisRig=rig?.chassisRig||actor.parts.body;

  // Track cumulative smooth auger & turbine spin angles so speed transitions never snap!
  actor.crawlerAugerAngle=(actor.crawlerAugerAngle||0)+poseDelta*(2.2+movementAmount*4.8+strike*24);
  actor.crawlerTurbineAngle=(actor.crawlerTurbineAngle||0)+poseDelta*(4.5+movementAmount*8.5+strike*14);

  // 1) Move the ONE unified chassis rig first so hips, plates, exhaust, and child head stay 100% attached!
  actor.group.rotation.x=strike*.035;
  actor.group.rotation.z=0;
  if(chassisRig){
    chassisRig.position.copy(chassisRig.userData.basePosition);
    chassisRig.rotation.copy(chassisRig.userData.baseRotation);
    // Heavy hydraulic gait suspension bob, subtle weight-shift roll, idle engine thrum & low aggressive lunge
    chassisRig.position.y+=Math.abs(stride)*.024+Math.sin(elapsed*2.4+seed)*idleBlend*.009-strike*.045;
    chassisRig.position.z+=strike*.16+snapPulse*.045;
    chassisRig.rotation.z+=stepWave*.042;
    chassisRig.rotation.x+=strike*.065+Math.sin(walkPhase*2)*movementAmount*.018+engineIdle*idleBlend*.006;
    chassisRig.rotation.y+=stepWave*.038;
    chassisRig.updateMatrix();
  }

  // Subtle vibration on seated dorsal plates (children of chassisRig — stay flush on the hull!)
  actor.parts.crawlerArmor.forEach((plate,index)=>{
    plate.position.copy(plate.userData.basePosition);
    plate.rotation.copy(plate.userData.baseRotation);
    plate.position.y+=Math.abs(stride)*.004+engineIdle*idleBlend*.0015+strike*.006;
    plate.rotation.x+=(index-1.5)*strike*.015;
  });

  // Flank hydraulic dampers compress smoothly with stride
  actor.parts.crawlerPistons.forEach((part,index)=>{
    const compression=Math.sin(walkPhase+index*Math.PI*.5)*movementAmount+strike*.25;
    part.position.copy(part.userData.basePosition);
    part.rotation.copy(part.userData.baseRotation);
    part.scale.copy(part.userData.baseScale);
    part.scale.y*=1+compression*.11;
  });

  // Rear slag turbine & rattling dual exhaust rain-flappers
  if(rig?.turbineFan){
    rig.turbineFan.rotation.z=actor.crawlerTurbineAngle;
  }
  if(rig?.exhaustFlaps){
    rig.exhaustFlaps.forEach((flap,idx)=>{
      const flutter=Math.max(0,Math.sin(elapsed*(10+movementAmount*10+strike*16)+idx*2.1+seed));
      flap.rotation.x=-.08-flutter*(.14+movementAmount*.22+strike*.42);
    });
  }

  // 2) Articulated head (child of chassisRig through neck bellows — NEVER detaches!)
  if(actor.parts.head){
    actor.parts.head.position.copy(actor.parts.head.userData.basePosition);
    actor.parts.head.rotation.copy(actor.parts.head.userData.baseRotation);
    // Predator scanning sweeps when idle, steady forward lock when stalking, low straight biting crunch on attack
    const scanSweep=Math.sin(elapsed*.95+seed)*idleBlend*.16+Math.sin(elapsed*2.4+seed*1.7)*idleBlend*.045;
    actor.parts.head.position.z+=strike*.075+snapPulse*.025;
    actor.parts.head.position.y-=strike*.028;
    actor.parts.head.rotation.x+=strike*.045+Math.sin(elapsed*1.9+seed)*idleBlend*.035;
    actor.parts.head.rotation.y+=scanSweep-stepWave*.045;
    actor.parts.head.rotation.z+=Math.sin(elapsed*.7+seed)*idleBlend*.045+Math.sin(elapsed*28)*strike*.018;
  }

  // Twin articulated mandible arms + counter-rotating 3D helical bore augers + inner crusher pincers
  if(rig?.mandibles){
    rig.mandibles.forEach((mandible,index)=>{
      const side=mandible.userData.crawlerSide||1;
      mandible.position.copy(mandible.userData.basePosition);
      mandible.rotation.copy(mandible.userData.baseRotation);
      // Flare wide during wind-up / snap sharply inward during crunch bite!
      const flare=Math.sin(bite*Math.PI)*.28-strike*.36;
      const drillVib=Math.sin(elapsed*36+index*1.9)*strike*.024;
      mandible.rotation.y+=side*(flare+Math.sin(elapsed*2.6+seed)*idleBlend*.025+drillVib);
      mandible.rotation.x-=strike*.06;
      mandible.position.z+=strike*.06;
    });
  }
  if(rig?.augers){
    rig.augers.forEach((auger)=>{
      const side=auger.userData.crawlerSide||1;
      auger.rotation.z=side*actor.crawlerAugerAngle;
    });
  }
  if(rig?.pincers){
    rig.pincers.forEach((pincer)=>{
      const side=pincer.userData.crawlerSide||1;
      pincer.rotation.copy(pincer.userData.baseRotation);
      pincer.rotation.y-=side*strike*.34;
    });
  }

  // Organic curved whip antennae twitching independently
  actor.parts.crawlerFeelers.forEach((feeler,idx)=>{
    const side=feeler.userData.crawlerSide||1;
    feeler.position.copy(feeler.userData.basePosition);
    feeler.rotation.copy(feeler.userData.baseRotation);
    feeler.rotation.x+=Math.sin(elapsed*3.1+seed+idx*1.6)*(.07+idleBlend*.055)-strike*.14;
    feeler.rotation.z+=side*(Math.sin(elapsed*2.1+seed+idx)*.055-strike*.16);
    feeler.rotation.y+=Math.sin(elapsed*4.3+seed+idx*2.3)*idleBlend*.065;
  });

  // Molten slag furnace, throat & hot auger tips pulse organically
  actor.parts.glows.forEach((part,index)=>{
    part.scale.copy(part.userData.baseScale).multiplyScalar(1+Math.sin(elapsed*4.6+seed+index)*.06+strike*.24);
  });

  // 3) True 2-bone IK alternating tripod scuttle gait (hips bolted live to chassisRig!)
  actor.parts.crawlerLegSets.forEach((leg)=>{
    const {side,rowIndex}=leg;
    const tripodOffset=((rowIndex+(side>0?1:0))%2)*Math.PI;
    const phase=walkPhase+tripodOffset;
    const cycle=((phase%(Math.PI*2))+Math.PI*2)%(Math.PI*2)/(Math.PI*2);
    const swingFrac=.38;
    const inSwing=cycle<swingFrac;
    const t=inSwing?cycle/swingFrac:(cycle-swingFrac)/(1-swingFrac);
    const eased=THREE.MathUtils.smootherstep(t,0,1);
    const stepZ=(inSwing?THREE.MathUtils.lerp(-.14,.15,eased):THREE.MathUtils.lerp(.15,-.14,eased))*movementAmount;
    const lift=(inSwing?Math.sin(t*Math.PI):0)*movementAmount;
    const spreadOut=(inSwing?Math.sin(t*Math.PI)*.038:0)*movementAmount;
    // Front legs brace wider & forward during strike lunge
    const attackBraceX=rowIndex===0?strike*.08:rowIndex===2?strike*.04:0;
    const attackBraceZ=rowIndex===0?strike*.09:rowIndex===2?-strike*.05:0;

    crawlerAnimatedAnkle.set(
      leg.ankle.x+side*(spreadOut+attackBraceX),
      leg.ankle.y+lift*.145,
      leg.ankle.z+stepZ+attackBraceZ,
    );
    const footPitch=-lift*.34;
    const footRoll=side*(lift*.14);
    _solveCrawlerLeg(leg,chassisRig,crawlerAnimatedAnkle,1.0,.42,footPitch,footRoll);
  });

  applyCrawlerMalfunctionEffects(actor,elapsed,0);
}

function animateBrokenDrone(actor,elapsed,movementAmount,walkPhase,attackStrength){
  const rig=actor.parts.brokenDrone;
  if(!rig)return;
  const previousElapsed=actor.brokenDronePoseElapsed;
  const poseDelta=previousElapsed===undefined||elapsed<previousElapsed?1/60:THREE.MathUtils.clamp(elapsed-previousElapsed,1/240,.1);
  actor.brokenDronePoseElapsed=elapsed;
  actor.brokenDroneMovementBlend=THREE.MathUtils.damp(actor.brokenDroneMovementBlend??0,movementAmount,7.5,poseDelta);
  const move=actor.brokenDroneMovementBlend,attack=THREE.MathUtils.smootherstep(THREE.MathUtils.clamp(attackStrength,0,1),.02,.78);
  const seed=actor.seed||0;
  const engineBeat=Math.sin(elapsed*3.1+seed);
  const sputterWave=Math.max(0,Math.sin(elapsed*2.05+seed*1.7)-.62)*2.6; // periodic failing-lift dip & recovery surge!
  const travelBeat=Math.sin(walkPhase*.72+seed);
  const faultBeat=Math.sin(elapsed*13.5+seed*2.3);

  actor.brokenDroneRotorAngle=(actor.brokenDroneRotorAngle||0)+poseDelta*(20+move*12+attack*18+sputterWave*14);

  [actor.parts.body,actor.parts.head,rig.intactWing,rig.workingRotor,rig.brokenHub,rig.brokenBladeUpper,rig.brokenBladeLower,rig.brokenShard,rig.hangingCable,rig.faultLight,
    ...rig.barrageBarrels,rig.workingThruster,rig.deadThruster,rig.intactTail,rig.damagedTail,rig.reactor,rig.reactorRing,rig.antenna,rig.loosePlate].forEach((part)=>part&&resetPart(part));
  if(rig.leftDownwash){resetPart(rig.leftDownwash);rig.leftDownwash.visible=true;}
  rig.muzzleFlashes?.forEach((f)=>{resetPart(f);f.visible=false;});
  actor.parts.rings.forEach((part,index)=>{resetPart(part);part.rotation[index%2?"z":"y"]+=elapsed*(2.4+index*.6+attackStrength*5);});
  actor.parts.glows.forEach((part,index)=>{resetPart(part);part.visible=true;part.scale.multiplyScalar(1+Math.sin(elapsed*(3.4+index*.09)+seed+index)*.06+attack*.18);});

  // Asymmetric crippled hover: constant starboard list from blown right nacelle, periodic sputter dip,
  // over-revved left-fan catch, and realistic forward nose-down bank into flight (+X = nose down!).
  const baseY=actor.animationBaseY??0;
  const listRoll=-.11-sputterWave*.075*(1-attack*.6)+travelBeat*move*.075-faultBeat*.012;
  actor.group.position.y=baseY+.78+engineBeat*.075-sputterWave*.055+travelBeat*move*.045+attack*.035;
  actor.group.rotation.x=move*.16-attack*.045+engineBeat*.018;
  actor.group.rotation.z=listRoll;

  // Left working 6-blade VTOL turbofan & glowing hover downwash carry the whole airframe
  rig.workingRotor.rotation.y=actor.brokenDroneRotorAngle;
  if(rig.leftDownwash){
    const thrust=1+move*.28+attack*.22+sputterWave*.35+Math.max(0,engineBeat)*.12;
    rig.leftDownwash.scale.y*=thrust;
    rig.leftDownwash.scale.x*=.94+Math.sin(elapsed*24)*.06;
    rig.leftDownwash.scale.z*=.94+Math.cos(elapsed*24)*.06;
  }
  rig.intactWing.rotation.z+=travelBeat*move*.035+sputterWave*.025;

  // Destroyed starboard nacelle twitches erratically while torn cables trail behind flight velocity!
  rig.brokenHub.rotation.z+=faultBeat*(.045+move*.04+attack*.07);
  rig.brokenBladeUpper.rotation.z+=faultBeat*(.055+attack*.11);
  rig.brokenBladeLower.rotation.x-=Math.sin(elapsed*8.3+seed)*(.045+move*.03);
  rig.brokenShard.rotation.z+=faultBeat*.025;
  rig.hangingCable.rotation.x+=.06+move*.34+Math.sin(elapsed*4.2+seed)*.09;
  rig.hangingCable.rotation.z+=Math.sin(elapsed*3.6+seed)*(.11+move*.08)-listRoll*.45;
  rig.loosePlate.rotation.z-=Math.abs(Math.sin(elapsed*7.5+seed))*(.045+move*.06+attack*.09);

  // Stabilized cyclops gimbal actively counter-rolls against fuselage list & scans/locks onto target!
  actor.parts.head.rotation.z-=listRoll*.78;
  actor.parts.head.rotation.y+=Math.sin(elapsed*.92+seed)*(1-move)*.20;
  actor.parts.head.rotation.x-=move*.12-attack*.08;
  actor.parts.head.position.z-=attack*.045;
  rig.eye.scale.copy(rig.eye.userData.baseScale).multiplyScalar(1+attack*.12+Math.max(0,engineBeat)*.05);

  // Sequential 3-barrel autocannon kickback & muzzle flash bursts
  const fireCycle=elapsed*22;
  rig.barrageBarrels.forEach((barrel,index)=>{
    const phase=Math.max(0,Math.sin(fireCycle-index*2.1));
    barrel.position.z-=attack*(.09+phase*.12);
    const flash=rig.muzzleFlashes?.[index];
    if(flash){
      flash.visible=attack>.22&&phase>.58;
      if(flash.visible)flash.scale.multiplyScalar(.85+phase*.55);
    }
  });

  // Left vectoring afterburner flares during flight, sputter recovery & firing
  rig.workingThruster.scale.y*=1+move*.45+attack*.28+sputterWave*.38+Math.max(0,engineBeat)*.14;
  rig.deadThruster.rotation.z+=faultBeat*.025;
  rig.intactTail.rotation.z+=travelBeat*move*.035;
  rig.damagedTail.rotation.z+=faultBeat*(.03+move*.04);
  rig.reactor.rotation.y+=elapsed*(2.0+move*1.4+attack*4.5);
  rig.reactorRing.rotation.z+=elapsed*(2.8+attack*7.5);
  rig.antenna.rotation.z+=Math.sin(elapsed*2.5+seed)*.055-travelBeat*move*.045;
  rig.faultLight.visible=Math.sin(elapsed*(7.2+attack*9)+seed)>-.38;
  applyCrawlerMalfunctionEffects(actor,elapsed,.48+sputterWave*.16,false,1);
  applyBrokenDroneBodyFailureEffects(actor,elapsed,0);
}

function animatePatrolBot(actor,elapsed,movementAmount,walkPhase,attackStrength){
  const rig=actor.parts.patrolBot;
  if(!rig)return;
  const previousElapsed=actor.patrolBotPoseElapsed;
  const poseDelta=previousElapsed===undefined||elapsed<previousElapsed?1/60:THREE.MathUtils.clamp(elapsed-previousElapsed,1/240,.1);
  actor.patrolBotPoseElapsed=elapsed;
  actor.patrolBotMovementBlend=THREE.MathUtils.damp(actor.patrolBotMovementBlend??0,movementAmount,10,poseDelta);
  const move=actor.patrolBotMovementBlend,attack=THREE.MathUtils.smootherstep(THREE.MathUtils.clamp(attackStrength,0,1),.02,.82);
  const seed=actor.seed||0,gait=walkPhase*.78,step=Math.sin(gait);
  const idle=1-move,breath=Math.sin(elapsed*2.0+seed),recoil=Math.sin(attack*Math.PI);

  resetPart(actor.parts.body);resetPart(actor.parts.head);
  if(rig.upperTorsoRig)resetPart(rig.upperTorsoRig);
  rig.elbows?.forEach(resetPart);
  rig.hands?.forEach(resetPart);
  rig.knees?.forEach(resetPart);
  rig.feet?.forEach(resetPart);
  actor.parts.legs.forEach(resetPart);actor.parts.arms.forEach(resetPart);
  actor.parts.weapons.forEach(resetPart);actor.parts.glows.forEach(resetPart);
  rig.muzzle.visible=false;

  const baseY=actor.deathBaseY??actor.animationBaseY??0;
  // Grounded military bipedal weight transfer (slight athletic crouch -> zero stiff robot legs!)
  actor.group.position.y=baseY+Math.abs(Math.cos(gait))*move*.024;
  actor.group.rotation.x=move*.035-attack*.02;
  actor.group.rotation.z=step*move*.018;

  // Pelvis sits slightly lowered in an athletic bent-knee stance; legs are children so hips NEVER separate!
  actor.parts.body.position.y+=-.026+breath*idle*.004-attack*.022;
  actor.parts.body.rotation.y+=step*move*.055;
  if(rig.upperTorsoRig){
    // Tactical bladed soldier torso yaw (-Y brings left shoulder +X cleanly forward toward rifle foregrip!)
    const stanceTwist=THREE.MathUtils.lerp(-.24,-.32,Math.max(move*.7,attack));
    rig.upperTorsoRig.rotation.y+=stanceTwist-step*move*.055;
    rig.upperTorsoRig.rotation.x+=.035+move*.040+attack*.035-recoil*.028;
    rig.upperTorsoRig.position.y+=breath*idle*.005;
  }

  // True 2-bone athletic bipedal combat stride + grounded staggered idle footing!
  // parts.legs[0] = RIGHT (-X), parts.legs[1] = LEFT (+X)
  actor.parts.legs.forEach((leg,index)=>{
    const isRight=index===0;
    const phase=gait+(isRight?Math.PI:0);
    const swing=Math.sin(phase);
    const lift=Math.max(0,Math.cos(phase))*move;
    const idleHipX=isRight?.08:-.10;
    const idleHipY=isRight?-.08:.08;
    const idleHipZ=isRight?-.035:.035;
    const hipPitch=idleHipX*idle-swing*move*.48+attack*(isRight?.10:-.12);
    const kneeBend=(.16*idle+(.14+lift*.64+Math.max(0,-swing)*move*.22)*move)+attack*.14;
    leg.rotation.x+=hipPitch;
    leg.rotation.y+=idleHipY*idle;
    leg.rotation.z+=idleHipZ*idle+(isRight?-.025:.025)*attack;
    if(rig.knees?.[index])rig.knees[index].rotation.x+=kneeBend;
    if(rig.feet?.[index])rig.feet[index].rotation.x-=hipPitch+kneeBend*.68;
  });

  // AUTHENTIC TWO-HANDED TACTICAL CARBINE HANDLING (rotation.order = "YXZ"! +Y swings INWARD across chest!)
  const rightArm=actor.parts.arms[0],leftArm=actor.parts.arms[1];
  const rightElbow=rig.elbows?.[0],leftElbow=rig.elbows?.[1];
  const combatAim=THREE.MathUtils.clamp(attack+move*.70,0,1);
  if(rightArm&&rightElbow){
    // Low-Ready (idle): rifle cradled diagonally across chest (+Y inward) with barrel slightly down
    // Combat-Aim (walk/attack): rifle shouldered cleanly pointing DEAD STRAIGHT downrange along world +Z!
    const shX=THREE.MathUtils.lerp(-.14,-.34,combatAim)-recoil*.06+step*move*.020;
    const shY=THREE.MathUtils.lerp(.18,.14,combatAim);
    const shZ=THREE.MathUtils.lerp(-.10,-.08,combatAim);
    const elX=THREE.MathUtils.lerp(-1.18,-1.22,combatAim)+recoil*.04;
    const elY=THREE.MathUtils.lerp(.32,.14,combatAim);
    const elZ=THREE.MathUtils.lerp(.06,.02,combatAim);
    rightArm.rotation.set(shX,shY,shZ,"YXZ");
    rightElbow.rotation.set(elX,elY,elZ,"YXZ");
  }
  if(rig.weapon){
    const wPitch=THREE.MathUtils.lerp(Math.PI*.44,Math.PI*.50,combatAim)-recoil*.035;
    const wRoll=THREE.MathUtils.lerp(-.24,.04,combatAim);
    const wYaw=THREE.MathUtils.lerp(.18,.04,combatAim);
    rig.weapon.rotation.set(wPitch,wYaw,wRoll,"YXZ");
    rig.weapon.position.y+=recoil*.050;
  }

  // Solve exact 2-bone analytical Left-Arm IK onto carbine's angled foregrip!
  solveHumanoidLeftArmIK(actor.group,rig.upperTorsoRig,leftArm,leftElbow,rig.upperArmLen||.305,rig.foreArmLen||.285,rig.foregripAnchor);

  // Counter-rotate head against bladed torso so helmet looks straight forward & executes calm perimeter sweeps!
  if(actor.parts.head&&rig.upperTorsoRig){
    const scanSweep=Math.sin(elapsed*.85+seed)*idle*.28;
    actor.parts.head.rotation.y+=-rig.upperTorsoRig.rotation.y*.88+scanSweep;
    actor.parts.head.rotation.x+=-.02+Math.sin(elapsed*1.5+seed)*idle*.02+attack*.03;
  }

  // Realistic firearm muzzle flash + subtle realistic micro-optic activity (NO loud neon pulsing!)
  const firePulse=Math.max(0,Math.sin(elapsed*28))*attack;
  rig.muzzle.visible=attack>.22&&firePulse>.42;
  if(rig.muzzle.visible){
    rig.muzzle.scale.copy(rig.muzzle.userData.baseScale).multiplyScalar(.82+firePulse*.58);
    rig.muzzle.rotation.z=elapsed*42;
  }
  if(rig.scanLens)rig.scanLens.scale.copy(rig.scanLens.userData.baseScale).multiplyScalar(1+attack*.18);
  if(rig.rangefinderLens)rig.rangefinderLens.visible=attack>.15||Math.sin(elapsed*2.5+seed)>.55;
  if(rig.statusLed)rig.statusLed.visible=Math.sin(elapsed*3.2+seed)>.35;
}

function animateRustGuard(actor,elapsed,movementAmount,walkPhase,attackStrength){
  const rig=actor.parts.rustGuard;
  if(!rig)return;
  const previousElapsed=actor.rustGuardPoseElapsed;
  const poseDelta=previousElapsed===undefined||elapsed<previousElapsed?1/60:THREE.MathUtils.clamp(elapsed-previousElapsed,1/240,.1);
  actor.rustGuardPoseElapsed=elapsed;
  actor.rustGuardMovementBlend=THREE.MathUtils.damp(actor.rustGuardMovementBlend??0,movementAmount,8,poseDelta);
  const move=actor.rustGuardMovementBlend,attack=THREE.MathUtils.clamp(attackStrength,0,1);
  const seed=actor.seed||0,gait=walkPhase*.64,step=Math.sin(gait),impact=Math.abs(Math.sin(gait));
  const idle=1-move,engine=Math.sin(elapsed*3.2+seed);
  const windup=Math.sin(THREE.MathUtils.clamp(attack/.42,0,1)*Math.PI);
  const strike=THREE.MathUtils.smootherstep(attack,.34,.66)*(1-THREE.MathUtils.smootherstep(attack,.92,1));

  resetPart(actor.parts.body);resetPart(actor.parts.head);
  if(rig.upperTorsoRig)resetPart(rig.upperTorsoRig);
  if(rig.cleaverElbow)resetPart(rig.cleaverElbow);
  if(rig.shieldElbow)resetPart(rig.shieldElbow);
  rig.hands?.forEach(resetPart);
  rig.knees?.forEach(resetPart);
  rig.feet?.forEach(resetPart);
  rig.exhaustFlaps?.forEach(resetPart);
  if(rig.shield)resetPart(rig.shield);
  actor.parts.legs.forEach(resetPart);actor.parts.arms.forEach(resetPart);
  actor.parts.weapons.forEach(resetPart);actor.parts.glows.forEach(resetPart);

  const baseY=actor.deathBaseY??actor.animationBaseY??0;
  // Massive weighted bipedal stomp: dips on heel plant, rises heavily over mid-stance
  actor.group.position.y=baseY+Math.abs(Math.cos(gait))*move*.022;
  actor.group.rotation.x=move*.045+strike*.055-windup*.04;
  actor.group.rotation.z=step*move*.026;

  // Grounded wide juggernaut pelvis (legs are children -> hips NEVER separate!)
  actor.parts.body.position.y+=-.032+engine*idle*.004-windup*.035-strike*.045;
  actor.parts.body.rotation.y+=step*move*.065-windup*.14+strike*.16;
  if(rig.upperTorsoRig){
    rig.upperTorsoRig.rotation.y+=.14*idle-step*move*.095-windup*.32+strike*.34;
    rig.upperTorsoRig.rotation.x+=.055+move*.045-windup*.09+strike*.14;
    rig.upperTorsoRig.position.y+=engine*idle*.005;
  }

  // Heavy 2-bone armored leg march & wide staggered melee guard footing!
  // parts.legs[0] = RIGHT (-X), parts.legs[1] = LEFT (+X)
  actor.parts.legs.forEach((leg,index)=>{
    const isRight=index===0;
    const phase=gait+(isRight?Math.PI:0);
    const swing=Math.sin(phase);
    const lift=Math.max(0,Math.cos(phase))*move;
    const idleHipX=isRight?.10:-.12;
    const idleHipY=isRight?-.10:.10;
    const idleHipZ=isRight?-.055:.055;
    const hipPitch=idleHipX*idle-swing*move*.44+(isRight?.12:-.18)*(windup+strike);
    const kneeBend=(.18*idle+(.14+lift*.58+Math.max(0,-swing)*move*.20)*move)+.18*(windup+strike);
    leg.rotation.x+=hipPitch;
    leg.rotation.y+=idleHipY*idle;
    leg.rotation.z+=idleHipZ*idle+(isRight?-.04:.04)*(windup+strike);
    if(rig.knees?.[index])rig.knees[index].rotation.x+=kneeBend;
    if(rig.feet?.[index])rig.feet[index].rotation.x-=hipPitch+kneeBend*.66;
  });

  // LEFT SHIELD ARM (+X): Vertical curved Tower Shield braced across front-left flank!
  if(rig.shieldArm&&rig.shieldElbow){
    const sArmX=-.26-step*move*.14-windup*.18-strike*.14;
    const sArmY=-.20-windup*.14+strike*.12;
    const sArmZ=.12+strike*.14;
    const sElX=-1.28+step*move*.10-windup*.08;
    const sElY=-.28-windup*.14+strike*.08;
    rig.shieldArm.rotation.set(sArmX,sArmY,sArmZ,"YXZ");
    rig.shieldElbow.rotation.set(sElX,sElY,0,"YXZ");
    if(rig.shield)rig.shield.rotation.set(Math.PI*.5,.24+windup*.16,0,"XYZ");
  }

  // RIGHT CLEAVER ARM (-X): Heavy low-ready carry -> towering overhead hoist -> brutal diagonal cleave!
  if(rig.cleaverArm&&rig.cleaverElbow){
    const cArmX=-.24+step*move*.26-windup*1.95-strike*1.05;
    const cArmY=-.16-windup*.26+strike*.58;
    const cArmZ=-.16-windup*.24+strike*.12;
    const cElX=-.78-step*move*.18-windup*.35+strike*.44;
    const cElY=-.08+strike*.34;
    rig.cleaverArm.rotation.set(cArmX,cArmY,cArmZ,"YXZ");
    rig.cleaverElbow.rotation.set(cElX,cElY,0,"YXZ");
    if(rig.weapon)rig.weapon.rotation.set(Math.PI*.5+strike*.28-windup*.14,0,-.12+strike*.42,"XYZ");
  }

  // Heavy helmet counter-rotates cleanly onto target & scans slowly while idle
  if(actor.parts.head&&rig.upperTorsoRig){
    actor.parts.head.rotation.y+=-rig.upperTorsoRig.rotation.y*.78+Math.sin(elapsed*.6+seed)*idle*.18;
    actor.parts.head.rotation.x+=-.03-windup*.06+strike*.08;
  }

  // Subtle realistic internal firebox coal breath & rattling exhaust rain-flappers!
  const furnacePulse=.5+.5*Math.sin(elapsed*5.2+seed);
  if(rig.furnace){
    rig.furnace.scale.copy(rig.furnace.userData.baseScale).multiplyScalar(1+furnacePulse*.04+attack*.08);
    if(rig.furnace.material?.emissiveIntensity!==undefined){
      rig.furnace.material.emissiveIntensity=1.05+furnacePulse*.35+attack*.65;
    }
  }
  if(rig.exhaustFlaps){
    const exhaustKick=Math.max(0,Math.sin(elapsed*(5.8+move*6+attack*8)+seed));
    rig.exhaustFlaps.forEach((flap,index)=>{
      const phaseKick=Math.max(0,Math.sin(elapsed*(6.2+move*5.5+attack*8)+index*1.4+seed));
      flap.rotation.x-=.12+impact*move*.32+phaseKick*(.18+attack*.42)+exhaustKick*.08;
    });
  }
}

function animatePulseDrone(actor,elapsed,movementAmount,walkPhase,attackStrength){
  const rig=actor.parts.pulseDrone;
  if(!rig)return;
  const previousElapsed=actor.pulseDronePoseElapsed;
  const poseDelta=previousElapsed===undefined||elapsed<previousElapsed?1/60:THREE.MathUtils.clamp(elapsed-previousElapsed,1/240,.1);
  actor.pulseDronePoseElapsed=elapsed;
  actor.pulseDroneMovementBlend=THREE.MathUtils.damp(actor.pulseDroneMovementBlend??0,movementAmount,7.5,poseDelta);
  const move=actor.pulseDroneMovementBlend,attack=THREE.MathUtils.smootherstep(THREE.MathUtils.clamp(attackStrength,0,1),.02,.84);
  const seed=actor.seed||0,hover=Math.sin(elapsed*2.45+seed),travel=Math.sin(walkPhase*.72+seed),recoil=Math.sin(attack*Math.PI);

  resetPart(actor.parts.body);resetPart(actor.parts.head);resetPart(rig.projectorRig);
  rig.stabilizers.forEach(resetPart);rig.nacelles.forEach(resetPart);
  actor.parts.weapons.forEach(resetPart);actor.parts.rings.forEach(resetPart);actor.parts.glows.forEach(resetPart);
  rig.muzzles.forEach((muzzle)=>{muzzle.visible=false;});

  const baseY=actor.animationBaseY??0;
  actor.group.position.y=baseY+1.15+hover*.1+Math.abs(travel)*move*.035+attack*.045;
  actor.group.rotation.x=-move*.14+travel*move*.025+attack*.04;
  actor.group.rotation.z=travel*move*.11+hover*.018-recoil*.025;

  actor.parts.body.rotation.y+=elapsed*.32;
  actor.parts.body.position.y+=hover*.012;
  actor.parts.head.rotation.y-=travel*move*.16;
  actor.parts.head.rotation.x+=hover*.025-attack*.07;
  actor.parts.head.position.z+=attack*.045;

  // Three gyroscopes counter-rotate on different axes, making the drone feel
  // stabilized by an active field instead of a single flat propeller.
  rig.gyroBands.forEach((band,index)=>{
    const direction=index%2?-1:1;
    band.rotation[index===0?"z":index===1?"y":"x"]+=direction*elapsed*(1.8+index*.65+move*1.4+attack*7);
    band.scale.multiplyScalar(1+attack*(.08+index*.025));
  });
  rig.stabilizers.forEach((stabilizer,index)=>{
    const phase=elapsed*2.1+index*Math.PI/2+seed;
    stabilizer.rotation.y+=Math.sin(phase)*(.035+move*.035);
    stabilizer.rotation.x+=hover*.018+travel*move*(index%2?.045:-.045);
    stabilizer.position.y+=Math.sin(phase)*.018;
  });
  rig.nacelles.forEach((nacelle,index)=>{
    const side=nacelle.userData.pulseDroneSide||1;
    nacelle.rotation.z-=side*(move*.08+attack*.045);
    nacelle.rotation.x+=travel*move*.045-recoil*.03;
    nacelle.position.z-=recoil*.075;
  });

  const firePulse=Math.max(0,Math.sin(elapsed*31))*attack;
  actor.parts.weapons.forEach((weapon,index)=>{weapon.position.z-=recoil*(.13+index*.02);});
  rig.muzzles.forEach((muzzle,index)=>{
    muzzle.visible=attack>.16&&Math.sin(elapsed*31+index*.7)>.05;
    if(muzzle.visible)muzzle.scale.multiplyScalar(1+firePulse*1.2);
  });
  rig.thrusters.forEach((thruster,index)=>{
    thruster.scale.y*=1+move*.4+attack*.18+Math.max(0,Math.sin(elapsed*8+index))* .12;
  });

  const pulse=.5+.5*Math.sin(elapsed*4.6+seed);
  rig.reactor.rotation.y+=elapsed*(2.8+move*2+attack*9);
  rig.reactor.rotation.z-=elapsed*(1.7+attack*5);
  rig.reactor.scale.multiplyScalar(1+pulse*.09+attack*.3);
  rig.reactorCage.rotation.z+=elapsed*(2.2+attack*7);
  rig.reactorCage.scale.multiplyScalar(1+attack*.16);
  rig.reactorLens.scale.multiplyScalar(1+attack*.34+firePulse*.2);
  rig.eye.scale.multiplyScalar(1+attack*.16);
  rig.eyeIris.scale.multiplyScalar(1+pulse*.1+attack*.35);
  rig.projectorCore.rotation.y+=elapsed*(1.5+attack*6);
  rig.projectorRing.rotation.z-=elapsed*(1.2+attack*4);
}

function animateShockSpider(actor,elapsed,movementAmount,walkPhase,attackStrength){
  const rig=actor.parts.shockSpider;
  if(!rig)return;
  const previousElapsed=actor.shockSpiderPoseElapsed;
  const poseDelta=previousElapsed===undefined||elapsed<previousElapsed?1/60:THREE.MathUtils.clamp(elapsed-previousElapsed,1/240,.1);
  actor.shockSpiderPoseElapsed=elapsed;
  actor.shockSpiderMovementBlend=THREE.MathUtils.damp(actor.shockSpiderMovementBlend??0,movementAmount,12,poseDelta);
  const move=actor.shockSpiderMovementBlend,attack=THREE.MathUtils.smootherstep(THREE.MathUtils.clamp(attackStrength,0,1),.02,.84);
  const seed=actor.seed||0,gait=walkPhase*.9,breath=Math.sin(elapsed*2.9+seed),bite=Math.sin(attack*Math.PI);

  resetPart(actor.parts.body);resetPart(actor.parts.head);
  rig.mandibles.forEach(resetPart);actor.parts.glows.forEach(resetPart);
  rig.legSets.forEach(({hip,knee,foot})=>{resetPart(hip);resetPart(knee);resetPart(foot);});

  const baseY=actor.deathBaseY??actor.animationBaseY??0;
  const scuttle=Math.sin(gait*2),bodyLift=Math.abs(scuttle)*move;
  actor.group.position.y=baseY+bodyLift*.024;
  actor.group.rotation.x=-attack*.08+Math.abs(Math.sin(gait))*move*.012;
  actor.group.rotation.z=scuttle*move*.018;

  actor.parts.body.position.y+=bodyLift*.035+breath*(1-move)*.008-attack*.045;
  actor.parts.body.rotation.y-=Math.sin(gait)*move*.035;
  actor.parts.body.rotation.x-=attack*.11;
  actor.parts.head.position.y+=breath*(1-move)*.01-attack*.055;
  actor.parts.head.position.z+=attack*(.28+bite*.09);
  actor.parts.head.rotation.x-=attack*(.2+bite*.07);
  actor.parts.head.rotation.y+=Math.sin(elapsed*.9+seed)*(1-move)*.075;

  // Alternating tetrapods plant four feet while the opposite four lift and
  // reach. Hip yaw creates travel; hip/knee roll creates visible clearance.
  rig.legSets.forEach(({side,row,hip,knee,foot})=>{
    const tripod=((row+(side>0?1:0))%2)*Math.PI;
    const phase=gait+tripod,swing=Math.sin(phase),lift=Math.max(0,swing)*move,plant=Math.max(0,-swing)*move;
    const front=row===0,reach=(1-row/3)*.025;
    hip.rotation.y+=swing*move*(.23+reach);
    hip.rotation.z-=side*(lift*.18-plant*.035+attack*(front?.26:.055));
    hip.position.y+=lift*.04-plant*.008-attack*(front?.02:.008);
    hip.position.z+=swing*move*.035+attack*(front?.11:-.015);
    knee.rotation.y-=swing*move*.12;
    knee.rotation.z+=side*(lift*.24+plant*.04+attack*(front?.18:.04));
    knee.position.y+=lift*.025;
    foot.rotation.x-=lift*.22+attack*(front?.18:0);
    foot.rotation.z+=side*(plant*.05+attack*(front?.08:0));
  });

  rig.mandibles.forEach((mandible,index)=>{
    const side=mandible.userData.shockSpiderSide||1;
    mandible.rotation.y-=side*(attack*(.46+bite*.2));
    mandible.rotation.x+=bite*.06;
    mandible.position.z+=attack*.08;
  });

  const charge=.5+.5*Math.sin(elapsed*7.5+seed),snap=Math.max(0,Math.sin(elapsed*27))*attack;
  rig.abdomenCoil.rotation.z+=elapsed*(2.5+move*2+attack*8);
  rig.abdomenCoil.scale.multiplyScalar(1+charge*.055+attack*.2);
  rig.abdomenCore.rotation.y-=elapsed*(2+attack*7);
  rig.abdomenCore.scale.multiplyScalar(1+charge*.1+attack*.3);
  rig.foreheadCoil.rotation.z-=elapsed*(3.2+attack*8);
  rig.crown.rotation.y+=elapsed*(2.6+move*2+attack*11);
  rig.crown.scale.multiplyScalar(1+charge*.14+snap*.25);
  rig.eyes.forEach((eye,index)=>eye.scale.multiplyScalar(1+attack*.14+Math.max(0,Math.sin(elapsed*5+index))* .035));
  rig.capacitors.forEach((part,index)=>{if(index%2)part.scale.multiplyScalar(1+charge*.08+attack*.18);});
}

function animateRiotUnit(actor,elapsed,movementAmount,walkPhase,attackStrength){
  const rig=actor.parts.riotUnit;
  if(!rig)return;
  const previousElapsed=actor.riotUnitPoseElapsed;
  const poseDelta=previousElapsed===undefined||elapsed<previousElapsed?1/60:THREE.MathUtils.clamp(elapsed-previousElapsed,1/240,.1);
  actor.riotUnitPoseElapsed=elapsed;
  actor.riotUnitMovementBlend=THREE.MathUtils.damp(actor.riotUnitMovementBlend??0,movementAmount,8,poseDelta);
  const move=actor.riotUnitMovementBlend,attack=THREE.MathUtils.smootherstep(THREE.MathUtils.clamp(attackStrength,0,1),.02,.86);
  const seed=actor.seed||0,gait=walkPhase*.6,step=Math.sin(gait),plant=Math.abs(Math.sin(gait)),impact=Math.sin(attack*Math.PI);

  resetPart(actor.parts.body);resetPart(actor.parts.head);
  actor.parts.legs.forEach(resetPart);actor.parts.arms.forEach(resetPart);
  actor.parts.weapons.forEach(resetPart);actor.parts.glows.forEach(resetPart);

  const baseY=actor.deathBaseY??actor.animationBaseY??0;
  actor.group.position.y=baseY+plant*move*.018;
  actor.group.rotation.x=-move*.035-attack*.085;
  actor.group.rotation.z=step*move*.018-impact*.012;

  actor.parts.body.position.y+=plant*move*.033-attack*.035;
  actor.parts.body.position.z+=attack*.12;
  actor.parts.body.rotation.y-=step*move*.025;
  actor.parts.body.rotation.x-=attack*.1;
  actor.parts.head.rotation.y+=Math.sin(elapsed*.55+seed)*(1-move)*.09-step*move*.02;
  actor.parts.head.rotation.x-=attack*.11;
  actor.parts.head.position.z+=attack*.09;

  actor.parts.legs.forEach((leg,index)=>{
    const side=index===0?-1:1,swing=Math.sin(gait+(index===0?0:Math.PI)),lift=Math.max(0,swing)*move;
    leg.rotation.x+=swing*move*.4-attack*.08;
    leg.rotation.z+=side*(lift*.045+attack*.07);
    leg.position.y+=lift*.045-attack*.022;
    leg.position.z+=swing*move*.05+attack*.08;
    if(rig.pistons[index]){resetPart(rig.pistons[index]);rig.pistons[index].scale.y*=1-lift*.13+attack*.08;}
  });

  const shieldArm=actor.parts.arms[0],batonArm=actor.parts.arms[1];
  if(shieldArm){
    shieldArm.rotation.x-=step*move*.07+attack*.2;
    shieldArm.rotation.z-=attack*.1;
    shieldArm.position.z+=attack*(.3+impact*.12);
    shieldArm.position.x+=attack*.035;
  }
  if(batonArm){
    batonArm.rotation.x+=step*move*.15-attack*(.25+impact*.16);
    batonArm.rotation.z+=attack*.16;
    batonArm.position.z+=attack*.08;
  }
  rig.baton.position.z+=impact*.055;

  const power=.5+.5*Math.sin(elapsed*5.2+seed),spark=Math.max(0,Math.sin(elapsed*24))*attack;
  rig.chestRing.rotation.z+=elapsed*(1.2+attack*4);
  rig.chestCore.rotation.y-=elapsed*(1.8+attack*6);
  rig.chestCore.scale.multiplyScalar(1+power*.07+attack*.2);
  rig.visor.scale.x*=1+attack*.1;
  rig.shieldRails.forEach((rail,index)=>rail.scale.y*=1+attack*.08+Math.max(0,Math.sin(elapsed*6+index*Math.PI))*.025);
  rig.shieldCore.rotation.z+=elapsed*(1.5+attack*7);rig.shieldCore.scale.multiplyScalar(1+attack*.28+impact*.15);
  rig.batonCoil.rotation.z-=elapsed*(2.5+attack*12);rig.batonCoil.scale.multiplyScalar(1+attack*.26+spark*.24);
  rig.batonTip.rotation.y+=elapsed*(3+attack*15);rig.batonTip.scale.multiplyScalar(1+power*.08+attack*.35+spark*.28);
  rig.emergencyLeft.visible=Math.sin(elapsed*7.5)>-.15;
  rig.emergencyRight.visible=Math.sin(elapsed*7.5+Math.PI)>-.15;
}

function animateShockSpiderDeath(actor,time){
  const rig=actor.parts.shockSpider,duration=actor.deathDuration||2.4;
  if(!rig)return time>=duration;
  const p=THREE.MathUtils.clamp(time/duration,0,1),collapse=THREE.MathUtils.smootherstep(p,.03,.62),fade=1-THREE.MathUtils.smootherstep(p,.68,1);
  const twitch=Math.sin(time*27+(actor.seed||0))*Math.max(0,1-p/.68),power=.5+.5*Math.sin(time*19);
  resetPart(actor.parts.body);resetPart(actor.parts.head);rig.mandibles.forEach(resetPart);actor.parts.glows.forEach(resetPart);
  rig.legSets.forEach(({hip,knee,foot})=>{resetPart(hip);resetPart(knee);resetPart(foot);});
  if(actor.baseScale)actor.group.scale.copy(actor.baseScale);
  actor.group.position.y=(actor.deathBaseY??0)-collapse*.035;
  actor.group.rotation.y=actor.deathBaseRotationY||0;
  actor.group.rotation.x=collapse*.06;actor.group.rotation.z=twitch*.012;
  actor.parts.body.position.y-=collapse*.2;actor.parts.body.rotation.x+=collapse*.18;actor.parts.body.scale.y*=1-collapse*.28;
  actor.parts.head.position.y-=collapse*.17;actor.parts.head.position.z+=collapse*.055;actor.parts.head.rotation.x+=collapse*.32+twitch*.035;
  rig.legSets.forEach(({side,row,hip,knee,foot},index)=>{
    const front=row<2?1:-1;
    hip.rotation.z-=side*(collapse*(.55+row*.06)+twitch*.025*(index%2?1:-1));
    hip.rotation.y+=front*collapse*(.13+row*.025);
    hip.position.y-=collapse*.09;
    hip.position.z+=front*collapse*.035;
    knee.rotation.z+=side*collapse*(.72+row*.05);
    knee.rotation.y-=front*collapse*.1;
    foot.rotation.x-=collapse*.42;
  });
  rig.mandibles.forEach((mandible)=>{const side=mandible.userData.shockSpiderSide||1;mandible.rotation.y-=side*(collapse*.34+twitch*.04);mandible.position.y-=collapse*.04;});
  rig.abdomenCoil.rotation.z+=time*(7-5*p);rig.abdomenCore.rotation.y-=time*(9-7*p);rig.foreheadCoil.rotation.z-=time*(8-6*p);rig.crown.rotation.y+=time*(11-9*p);
  actor.parts.glows.forEach((part,index)=>{
    part.visible=fade>.01&&(p<.5||Math.sin(time*(22+index*.2)+index)>-.2);
    part.scale.multiplyScalar(.72+power*(1-p)*.36);
  });
  actor.group.traverse((child)=>{if(child.isMesh&&child.material){child.material.transparent=true;child.material.opacity=(child.userData.baseOpacity??1)*fade;}});
  return p>=1;
}

function animateGlowRat(actor,elapsed,movementAmount,walkPhase,attackStrength){
  const rig=actor.parts.glowRat;
  if(!rig)return;
  for(const effect of [...(rig.rushMotes||[]),...(rig.rushStreaks||[]),...(rig.rushRings||[]),...(rig.rushEchoes||[])])effect.visible=false;
  const previousElapsed=actor.glowRatPoseElapsed;
  const poseDelta=previousElapsed===undefined||elapsed<previousElapsed?1/60:THREE.MathUtils.clamp(elapsed-previousElapsed,1/240,.1);
  actor.glowRatPoseElapsed=elapsed;
  actor.glowRatMovementBlend=THREE.MathUtils.damp(actor.glowRatMovementBlend??0,movementAmount,11,poseDelta);

  const move=actor.glowRatMovementBlend;
  const attack=THREE.MathUtils.smootherstep(THREE.MathUtils.clamp(attackStrength,0,1),.015,.82);
  const snapJaw=Math.sin(THREE.MathUtils.clamp(attackStrength,0,1)*Math.PI);
  const seed=actor.seed||0;
  const gait=walkPhase*.78;
  const step=Math.sin(gait),doubleStep=Math.sin(gait*2);
  const idle=1-move;
  const breath=Math.sin(elapsed*2.6+seed);
  const sniff=Math.sin(elapsed*(5.2+move*1.8)+seed*.7);
  const biteRattle=Math.sin(elapsed*30+seed)*attack;

  resetPart(actor.parts.body);resetPart(actor.parts.head);
  if(rig.lowerJaw)resetPart(rig.lowerJaw);
  actor.parts.legs.forEach(resetPart);
  rig.tailSegments.forEach(resetPart);
  rig.ears.forEach(resetPart);
  rig.whiskers.forEach(resetPart);
  rig.teeth.forEach(resetPart);
  rig.eyes.forEach(resetPart);
  resetPart(rig.nose);resetPart(rig.mouth);
  actor.parts.glows.forEach(resetPart);

  const baseY=actor.deathBaseY??actor.animationBaseY??0;
  actor.group.position.y=baseY+Math.abs(doubleStep)*move*.02;
  actor.group.rotation.x=move*.045+attack*.05;
  actor.group.rotation.z=doubleStep*move*.022+biteRattle*.006;

  // Unified hunched rodent torso: fluid bounding gait, breathing ribs, coiled forward bite lunge!
  actor.parts.body.position.y+=Math.abs(doubleStep)*move*.032+breath*idle*.008-attack*.025;
  actor.parts.body.position.z+=attack*.16;
  actor.parts.body.rotation.x+=step*move*.055-attack*.04;
  actor.parts.body.rotation.z+=doubleStep*move*.026;
  actor.parts.body.scale.y*=1+breath*idle*.025-attack*.06;
  actor.parts.body.scale.z*=1+attack*.08;

  // 4 crouched digitigrade rodent limbs synced seamlessly with the torso
  actor.parts.legs.forEach((leg,index)=>{
    const phase=gait+((index===0||index===3)?0:Math.PI);
    const swing=Math.sin(phase),lift=Math.max(0,swing)*move,plant=Math.max(0,-swing)*move;
    const side=index%2===0?-1:1,front=index>=2;
    leg.position.y+=lift*.072-plant*.008-attack*(front?.018:.01);
    leg.position.z+=swing*move*(front?.10:.095)+attack*(front?.14:-.02);
    leg.position.x+=side*(lift*.012+attack*(front?.02:.025));
    leg.rotation.x+=swing*move*(front?.48:.44)-attack*(front?.22:-.1);
    leg.rotation.z+=side*(lift*.08+plant*.03);
  });

  // Attached rodent head (child of bodyRig — stays 100% connected to neck scruff!)
  actor.parts.head.position.y+=sniff*(.008+idle*.01)-attack*.012;
  actor.parts.head.position.z+=attack*.055;
  actor.parts.head.rotation.x+=sniff*idle*.055-step*move*.065-attack*.12+biteRattle*.025;
  actor.parts.head.rotation.y+=Math.sin(elapsed*1.15+seed)*idle*.12+biteRattle*.035;
  actor.parts.head.rotation.z+=doubleStep*move*.02;

  // Articulated lower jaw snaps wide open during bite lunge!
  if(rig.lowerJaw){
    rig.lowerJaw.rotation.x+=.04+idle*Math.max(0,sniff)*.06+attack*.42+snapJaw*.26;
  }

  // Concave organic rat ears twitch while alert & pin flat back during aggressive bite!
  rig.ears.forEach((ear,index)=>{
    const side=ear.userData.glowRatSide||1;
    ear.rotation.x-=attack*.42-Math.sin(elapsed*5.5+index)*idle*.04;
    ear.rotation.z-=side*(attack*.32-sniff*idle*.045);
  });
  rig.whiskers.forEach((whisker)=>{
    const side=whisker.userData.glowRatSide||1,row=whisker.userData.glowRatRow??1;
    whisker.rotation.y+=side*(sniff*.06+attack*.18);
    whisker.rotation.z+=side*((row-1)*.03+biteRattle*.02);
  });
  rig.nose.position.y+=sniff*.007+biteRattle*.005;

  // Continuous 7-link parent-child S-curve scaly rat tail (smooth traveling whip wave!)
  rig.tailSegments.forEach((segment,index)=>{
    const travelWave=Math.sin(elapsed*(move>0?8.2:2.6)-index*.68+seed);
    const whip=Math.sin(elapsed*14-index*.52)*attack;
    const yawAmp=.045+index*.014;
    segment.rotation.y+=travelWave*yawAmp*(.38+move*.95)+whip*(.05+index*.016);
    segment.rotation.x+=Math.cos(elapsed*(move>0?7.0:2.2)-index*.62+seed)*(.022+index*.008)*(.3+move*.7)-attack*.03;
  });

  // Bioluminescent dorsal isotope sacs & subsurface fur veins pulse organically (NO spinning!)
  const bioPulse=Math.sin(elapsed*3.8+seed);
  if(actor.bodyMaterial){
    actor.bodyMaterial.emissiveIntensity=.68+bioPulse*.14+move*.15+attack*.42;
  }
  if(rig.dorsalHalo)rig.dorsalHalo.visible=false;
  if(rig.bodyAura)rig.bodyAura.visible=false;
  if(rig.headAura)rig.headAura.visible=false;
  actor.parts.glows.forEach((glow,index)=>{
    const pulse=Math.sin(elapsed*(3.6+index*.05)+seed+index*.55);
    glow.scale.multiplyScalar(1+pulse*.05+move*.025+attack*.12);
    glow.visible=true;
  });
  if(rig.dorsalCore){
    rig.dorsalCore.scale.multiplyScalar(1+Math.max(0,biteRattle)*.1);
  }
}

function animateGlowRatStunned(actor,elapsed,stunP){
  const rig=actor.parts.glowRat;
  if(!rig)return;
  if(actor.glowRatStunStartedAt===undefined||elapsed<(actor.glowRatStunLastElapsed??elapsed))actor.glowRatStunStartedAt=elapsed;
  actor.glowRatStunLastElapsed=elapsed;
  const transitionTime=Math.max(0,elapsed-actor.glowRatStunStartedAt);
  const settle=THREE.MathUtils.smootherstep(THREE.MathUtils.clamp(transitionTime/.48,0,1),0,1);
  const seed=actor.seed||0;
  const seizure=Math.sin(stunP*Math.PI*14+seed*3.1)*settle;
  const tremor=Math.sin(stunP*Math.PI*34+seed*5.7)*settle;
  const powerPulse=.5+.5*Math.sin(stunP*Math.PI*10+seed);
  const baseY=actor.deathBaseY??actor.animationBaseY??0;

  // Upright stunned crouch: unified torso settles low onto the floor while attached head droops naturally.
  actor.group.position.y=THREE.MathUtils.lerp(actor.group.position.y,baseY,settle);
  actor.group.rotation.x=THREE.MathUtils.lerp(actor.group.rotation.x,0,settle);
  actor.group.rotation.z=THREE.MathUtils.lerp(actor.group.rotation.z,0,settle);
  actor.parts.body.position.y-=(.105+powerPulse*.008)*settle;
  actor.parts.body.rotation.x+=.06*settle+seizure*.014;
  actor.parts.body.rotation.z+=tremor*.01;
  actor.parts.body.scale.y*=THREE.MathUtils.lerp(1,.86+powerPulse*.02,settle);
  actor.parts.head.rotation.x+=.18*settle+seizure*.03;
  actor.parts.head.rotation.z+=tremor*.014;
  if(rig.lowerJaw){
    rig.lowerJaw.rotation.x+=.28*settle+powerPulse*.12*settle;
  }

  actor.parts.legs.forEach((leg,index)=>{
    const legSide=index%2===0?-1:1,front=index>=2;
    leg.position.x+=legSide*(front?.09:.11)*settle;
    leg.position.y-=.065*settle;
    leg.position.z+=(front?.09:-.08)*settle;
    leg.rotation.x+=(front?-.65:.58)*settle+tremor*.02*(index%2?-1:1);
    leg.rotation.z-=legSide*(.58*settle+seizure*.015);
  });
  rig.ears.forEach((ear,index)=>{
    const earSide=ear.userData.glowRatSide||1;
    ear.rotation.z-=earSide*(.42*settle+seizure*.035)+tremor*.02*(index%2?-1:1);
  });
  rig.tailSegments.forEach((segment,index)=>{
    const tailSpasm=Math.sin(stunP*Math.PI*(16+index*.35)-index*.75+seed);
    segment.rotation.y+=tailSpasm*(.04+index*.014)*settle;
    segment.rotation.x+=Math.cos(stunP*Math.PI*12-index*.6)*(.02+index*.008)*settle;
  });
  rig.nose.position.y+=tremor*.006;
  rig.eyes.forEach((eye,index)=>{
    if(index%2===1){
      eye.visible=settle<.45||Math.sin(stunP*Math.PI*22+index+seed)>-.25;
      eye.scale.multiplyScalar(THREE.MathUtils.lerp(1,.86+powerPulse*.22,settle));
    }
  });
  actor.parts.glows.forEach((glow,index)=>{
    const active=Math.sin(stunP*Math.PI*(16+index*.08)+index*.7+seed)>-.48;
    glow.visible=settle<.45||active;
    glow.scale.multiplyScalar(THREE.MathUtils.lerp(1,.82+powerPulse*.28,settle));
  });
  if(rig.dorsalCore){
    rig.dorsalCore.visible=true;
    rig.dorsalCore.scale.multiplyScalar(THREE.MathUtils.lerp(1,.9+powerPulse*.28,settle));
  }
}

function animateGlowRatDeath(actor,time){
  const rig=actor.parts.glowRat,duration=actor.deathDuration||2.4;
  if(!rig)return time>=duration;
  const p=THREE.MathUtils.clamp(time/duration,0,1),seed=actor.seed||0,side=((seed%1)>.5?1:-1);
  const failure=THREE.MathUtils.smootherstep(p,0,.24);
  const collapse=THREE.MathUtils.smootherstep(p,.12,.68);
  const impact=THREE.MathUtils.smootherstep(p,.55,.78);
  const fade=1-THREE.MathUtils.smootherstep(p,.7,1);
  // The rupture reaches full force in roughly the first 0.13 seconds. The
  // collapse still adds weight, but it now begins underneath the explosion.
  const rupture=THREE.MathUtils.smootherstep(p,0,.055);
  const debrisTravel=rupture*(.16+p*1.72);
  // Low presets shorten and thin only the explosion FX; the actual detached
  // body animation remains intact. This cuts transparent draw calls without
  // changing damage, timing, or the indicator radius.
  const fxP=THREE.MathUtils.clamp(p*(1.38-enemyEffectQuality*.38),0,1);
  const modelWorldScale=Math.max(.1,actor.baseScale?.x||actor.group.scale.x||1);
  const blastLocalRadius=2.6/modelWorldScale;
  const eyeFade=1-THREE.MathUtils.smootherstep(p,.12,.66);
  const convulsion=Math.sin(time*24+seed*4.1)*(1-collapse);
  const aftershock=Math.sin(time*17+seed*2.7)*(1-impact)*failure;
  const radiationSurge=Math.max(0,Math.sin(time*(17+failure*14)+seed))*Math.max(0,1-p/.72);

  resetPart(actor.parts.body);resetPart(actor.parts.head);
  if(rig.lowerJaw)resetPart(rig.lowerJaw);
  actor.parts.legs.forEach(resetPart);
  rig.tailSegments.forEach(resetPart);
  rig.ears.forEach(resetPart);
  rig.whiskers.forEach(resetPart);
  rig.teeth.forEach(resetPart);
  rig.eyes.forEach(resetPart);
  resetPart(rig.nose);resetPart(rig.mouth);
  actor.parts.glows.forEach((glow)=>{resetPart(glow);glow.visible=true;});

  if(actor.baseScale)actor.group.scale.copy(actor.baseScale);
  actor.group.position.y=actor.deathBaseY??0;
  actor.group.rotation.y=actor.deathBaseRotationY||0;
  actor.group.rotation.x=0;
  actor.group.rotation.z=0;

  actor.parts.body.position.y-=collapse*.09+impact*.06;
  actor.parts.body.position.z+=collapse*.03;
  actor.parts.body.rotation.x+=collapse*.14+aftershock*.025;
  actor.parts.body.rotation.z+=aftershock*.012;
  actor.parts.body.scale.y*=1-impact*.18;
  actor.parts.body.scale.z*=1+impact*.05;
  actor.parts.head.rotation.x+=collapse*.32+impact*.12+convulsion*.04;
  actor.parts.head.rotation.z+=aftershock*.014;
  if(rig.lowerJaw)rig.lowerJaw.rotation.x+=collapse*.48;

  actor.parts.legs.forEach((leg,index)=>{
    const legSide=index%2===0?-1:1,front=index>=2;
    leg.position.x+=legSide*collapse*(front?.10:.09);
    leg.position.y-=collapse*(front?.05:.04);
    leg.position.z+=collapse*(front?.10:-.08);
    leg.rotation.x+=collapse*(front?-.72:.55)+aftershock*.045*(index%2?1:-1);
    leg.rotation.z+=legSide*collapse*(front?.42:.32);
  });
  rig.ears.forEach((ear,index)=>{
    const earSide=ear.userData.glowRatSide||1;
    ear.rotation.z-=earSide*(collapse*.52)+convulsion*.025*(index%2?1:-1);
  });
  rig.tailSegments.forEach((segment,index)=>{
    const slack=THREE.MathUtils.smootherstep(p,.18+index*.018,.72+index*.012);
    segment.rotation.y+=side*slack*(.04+index*.02)+convulsion*(.014+index*.006)*(1-slack);
    segment.rotation.x-=slack*(.03+index*.012);
  });
  rig.eyes.forEach((eye,index)=>{
    if(index%2===1){
      eye.visible=eyeFade>.025&&(p>.48||Math.sin(time*(22+index)+seed)>-.3);
      eye.scale.multiplyScalar(.62+eyeFade*.38);
    }
  });

  actor.parts.glows.forEach((glow,index)=>{
    const unstable=p<.66&&Math.sin(time*(19+index*.11)+index*.63+seed)>THREE.MathUtils.lerp(-.92,.12,p/.66);
    glow.visible=fade>.015&&(p>=.66||unstable);
    glow.scale.multiplyScalar(.5+fade*.45+radiationSurge*(.18+index%3*.025));
  });
  if(rig.dorsalCore){
    rig.dorsalCore.visible=fade>.01;
    rig.dorsalCore.scale.multiplyScalar(.4+fade*.5+radiationSurge*.38);
  }

  // Disassemble the real model at the same instant as the radiation flash.
  // Every stored mesh receives its own deterministic vector and angular
  // momentum, so teeth, eyes, armor, organs, paws and tail pieces separate
  // instead of the intact rat merely shrinking or falling over.
  rig.explosionPieces?.forEach((piece,index)=>{
    const direction=piece.userData.glowRatExplosionDirection;
    const spin=piece.userData.glowRatExplosionSpin;
    const speed=piece.userData.glowRatExplosionSpeed||.6;
    piece.position.copy(piece.userData.basePosition).addScaledVector(direction,debrisTravel*speed);
    piece.position.y-=p*p*(.24+(index%5)*.035);
    piece.rotation.copy(piece.userData.baseRotation);
    piece.rotation.x+=spin.x*p*(2.5+index%3);
    piece.rotation.y+=spin.y*p*(2.2+index%4*.45);
    piece.rotation.z+=spin.z*p*(2.7+index%2);
    const fragmentFade=1-THREE.MathUtils.smootherstep(p,.72,1);
    piece.scale.copy(piece.userData.baseScale).multiplyScalar(Math.max(.04,fragmentFade));
    piece.visible=fragmentFade>.015;
  });

  // Long tapered rays make a faceted 3D blast rather than a flat circular
  // effect. They punch outward first and disappear before the debris settles.
  const rayLife=1-THREE.MathUtils.smootherstep(fxP,.16,.43);
  const rayEnvelope=Math.sin(Math.min(1,fxP/.3)*Math.PI)*rayLife;
  const shardLimit=Math.max(4,Math.ceil((rig.explosionShards?.length||0)*enemyEffectQuality));
  rig.explosionShards?.forEach((shard,index)=>{
    if(index>=shardLimit){shard.visible=false;return;}
    const direction=shard.userData.glowRatExplosionDirection;
    shard.visible=rupture>.01&&rayLife>.01;
    shard.position.copy(rig.explosionOrigin).addScaledVector(direction,rupture*blastLocalRadius*(.4+fxP*1.8));
    shard.rotation.copy(shard.userData.baseRotation);
    shard.rotation.y+=fxP*(index%2?3.4:-3.4);
    shard.scale.copy(shard.userData.baseScale);
    shard.scale.x*=Math.max(.01,rayEnvelope*(1+(index%3)*.16));
    shard.scale.y*=Math.max(.01,rayEnvelope*(3.1+(index%4)*.32));
    shard.scale.z*=Math.max(.01,rayEnvelope);
  });

  // A white-hot ignition core is swallowed by overlapping orange and red
  // lobes. Their different expansion rates create the rolling silhouette of
  // a fireball rather than a collection of uniformly expanding circles.
  const ignition=THREE.MathUtils.smootherstep(fxP,0,.035);
  const coreLife=1-THREE.MathUtils.smootherstep(fxP,.045,.2);
  if(rig.explosionCore){
    rig.explosionCore.visible=ignition>.01&&coreLife>.01;
    rig.explosionCore.position.copy(rig.explosionOrigin);
    rig.explosionCore.scale.copy(rig.explosionCore.userData.baseScale).multiplyScalar((.25+ignition*blastLocalRadius*4.8)*coreLife);
  }
  const flameLife=1-THREE.MathUtils.smootherstep(fxP,.2,.52);
  const flameLimit=Math.max(3,Math.ceil((rig.explosionFireballs?.length||0)*enemyEffectQuality));
  rig.explosionFireballs?.forEach((fireball,index)=>{
    if(index>=flameLimit){fireball.visible=false;return;}
    const direction=fireball.userData.glowRatExplosionDirection;
    const phase=fireball.userData.glowRatExplosionPhase||0;
    const roll=.82+Math.sin(fxP*28+phase)*.18;
    fireball.visible=ignition>.01&&flameLife>.01;
    fireball.position.copy(rig.explosionOrigin).addScaledVector(direction,ignition*blastLocalRadius*Math.min(.72,.2+fxP*2.6));
    fireball.position.y+=fxP*blastLocalRadius*(.03+(index%4)*.012);
    fireball.rotation.copy(fireball.userData.baseRotation);
    fireball.rotation.x+=fxP*(index%2?3.2:-3.2);
    fireball.rotation.y+=fxP*(2.1+(index%5)*.34);
    fireball.scale.copy(fireball.userData.baseScale).multiplyScalar(Math.max(.02,ignition*blastLocalRadius*(2.9+fxP*5.2)*flameLife*roll));
  });

  const chipLife=1-THREE.MathUtils.smootherstep(fxP,.48,.88);
  const chipLimit=Math.max(4,Math.ceil((rig.explosionFragments?.length||0)*enemyEffectQuality));
  rig.explosionFragments?.forEach((fragment,index)=>{
    if(index>=chipLimit){fragment.visible=false;return;}
    const direction=fragment.userData.glowRatExplosionDirection;
    const speed=fragment.userData.glowRatExplosionSpeed||1;
    fragment.visible=rupture>.01&&chipLife>.01;
    fragment.position.copy(rig.explosionOrigin).addScaledVector(direction,rupture*blastLocalRadius*(.12+fxP*speed*.62));
    fragment.position.y-=fxP*fxP*(.35+(index%4)*.08);
    fragment.rotation.copy(fragment.userData.baseRotation);
    fragment.rotation.x+=p*(5.4+index%5);
    fragment.rotation.y+=p*(index%2?7.2:-7.2);
    fragment.rotation.z+=p*(3.8+index%4);
    fragment.scale.copy(fragment.userData.baseScale).multiplyScalar(Math.max(.02,chipLife));
  });

  const smokeBirth=THREE.MathUtils.smootherstep(fxP,.025,.11);
  const wispLife=1-THREE.MathUtils.smootherstep(fxP,.48,.9);
  const smokeLimit=Math.max(2,Math.ceil((rig.explosionWisps?.length||0)*enemyEffectQuality));
  rig.explosionWisps?.forEach((wisp,index)=>{
    if(index>=smokeLimit){wisp.visible=false;return;}
    const direction=wisp.userData.glowRatExplosionDirection;
    const speed=wisp.userData.glowRatExplosionSpeed||.5;
    wisp.visible=smokeBirth>.01&&wispLife>.01;
    wisp.position.copy(rig.explosionOrigin).addScaledVector(direction,smokeBirth*(.04+p*speed*.75));
    wisp.position.y+=smokeBirth*p*(.36+(index%3)*.09);
    wisp.rotation.y+=p*(index%2?1.8:-1.8);
    wisp.scale.copy(wisp.userData.baseScale).multiplyScalar((.2+smokeBirth*(1.35+p*3.2))*wispLife);
  });

  // Two irregular body-shaped flashes briefly swell out from the torso and
  // skull, adding volume without reducing the effect to a plain circle.
  const auraLife=1-THREE.MathUtils.smootherstep(fxP,.055,.22);
  for(const [aura,multiplier] of [[rig.bodyAura,1.25],[rig.headAura,1.4]]){
    if(!aura)continue;
    aura.visible=rupture>.01&&auraLife>.01;
    aura.scale.copy(aura.userData.baseScale).multiplyScalar((.7+rupture*(1+p*multiplier))*auraLife);
  }

  actor.group.traverse((child)=>{
    if(!child.isMesh||!child.material)return;
    if(child.userData.glowRatDeathBaseOpacity===undefined){
      child.userData.glowRatDeathBaseOpacity=child.userData.baseOpacity??child.material.opacity;
    }
    child.material.transparent=true;
    child.material.opacity=child.userData.glowRatDeathBaseOpacity*fade;
  });
  return p>=1;
}

export function applyEnemyPose(actor,{elapsed=0,movementAmount=0,walkPhase=elapsed*(actor.speed||actor.type?.speed||1)*4.2,attackStrength=0,stunnedProgress=null}={}){
  const stride=Math.sin(walkPhase)*movementAmount;
  if(actor.typeId===1||actor.id===1)animateCrawler(actor,elapsed,movementAmount,walkPhase,attackStrength);
  else if(actor.typeId===2||actor.id===2)animateBrokenDrone(actor,elapsed,movementAmount,walkPhase,attackStrength);
  else if(actor.typeId===3||actor.id===3)animateGlowRat(actor,elapsed,movementAmount,walkPhase,attackStrength);
  else if(actor.typeId===4||actor.id===4)animatePatrolBot(actor,elapsed,movementAmount,walkPhase,attackStrength);
  else if(actor.typeId===5||actor.id===5)animateRustGuard(actor,elapsed,movementAmount,walkPhase,attackStrength);
  else if(actor.typeId===6||actor.id===6)animatePulseDrone(actor,elapsed,movementAmount,walkPhase,attackStrength);
  else if(actor.typeId===7||actor.id===7)animateShockSpider(actor,elapsed,movementAmount,walkPhase,attackStrength);
  else if(actor.typeId===8||actor.id===8)animateRiotUnit(actor,elapsed,movementAmount,walkPhase,attackStrength);
  else{
    // Start every generic pose from a stable root transform. Stunned used to
    // add rotation and subtract height every frame, eventually sinking units.
    actor.group.rotation.z=0;
    if(!actor.flying)actor.group.position.y=actor.deathBaseY??actor.animationBaseY??0;
    actor.parts.legs.forEach((part,index)=>{resetPart(part);if([1,3,7,17].includes(actor.typeId||actor.id))part.rotation.z+=stride*(index%2?.12:-.12);else part.rotation.x+=stride*(index%2?.18:-.18);});
    actor.parts.arms.forEach((part,index)=>{resetPart(part);part.rotation.x+=stride*(index%2?-.12:.12)-attackStrength*.5;});
    actor.parts.rotors.forEach((part,index)=>{resetPart(part);part.rotation.y+=elapsed*(index%2?-13:13);});
    actor.parts.weaponRotors?.forEach((part,index)=>{resetPart(part);if(attackStrength>.01)part.rotation.y+=elapsed*(index%2?-24:24)*attackStrength;});
    actor.parts.rings.forEach((part,index)=>{resetPart(part);part.rotation[index%2?"z":"y"]+=elapsed*(1.5+index*.7+attackStrength*8);});
    actor.parts.glows.forEach((part,index)=>part.scale.copy(part.userData.baseScale).multiplyScalar(1+Math.sin(elapsed*(2.4+index*.07)+(actor.seed||0)+index)*.045+attackStrength*.08));
    actor.parts.weapons.forEach((part)=>{resetPart(part);part.position.z-=attackStrength*.13;});
    if(actor.parts.body){resetPart(actor.parts.body);if(!actor.flying)actor.parts.body.position.y+=Math.abs(stride)*.035;}
    if(actor.parts.head)resetPart(actor.parts.head);
    const melee=(actor.type?.range??actor.range)<=5,lunge=attackStrength*(melee?.24:-.07);
    if(actor.parts.body){actor.parts.body.position.z=actor.parts.body.userData.basePosition.z+lunge;actor.parts.body.rotation.x=actor.parts.body.userData.baseRotation.x+attackStrength*(melee?-.16:.07);}
    if(actor.parts.head){actor.parts.head.position.z=actor.parts.head.userData.basePosition.z+lunge*1.15;actor.parts.head.rotation.x=actor.parts.head.userData.baseRotation.x+attackStrength*(melee?-.2:.05);}
    actor.group.rotation.x=attackStrength*(melee?-.1:.045);
    if(actor.flying){const baseY=actor.animationBaseY??0;actor.group.position.y=baseY+1.15+Math.sin(elapsed*2.4+(actor.seed||0))*.25+attackStrength*.1;}
  }
  if(stunnedProgress!==null){
    const stunP=THREE.MathUtils.clamp(stunnedProgress,0,1),arc=Math.sin(stunP*Math.PI),crawler=actor.typeId===1||actor.id===1;
    if(crawler){
      const sway=Math.sin(stunP*Math.PI*2),faultPulse=.5+.5*Math.sin(stunP*Math.PI*8),jolt=Math.sin(stunP*Math.PI*18)*(.025+faultPulse*.025);
      const rig=actor.parts.scrapCrawler;
      const chassisRig=rig?.chassisRig||actor.parts.body;
      actor.group.rotation.z=jolt*.35;
      if(chassisRig){
        chassisRig.rotation.z+=sway*.085+jolt*1.2;
        chassisRig.rotation.x+=.06+faultPulse*.035;
        chassisRig.position.y-=.085+faultPulse*.025;
        chassisRig.updateMatrix();
      }
      if(actor.parts.head){
        actor.parts.head.rotation.z+=Math.sin(stunP*Math.PI*10)*.14+jolt;
        actor.parts.head.rotation.y+=sway*.1;
        actor.parts.head.rotation.x+=.16+faultPulse*.08;
      }
      if(rig?.mandibles){
        rig.mandibles.forEach((part,index)=>{part.rotation.y+=(part.userData.crawlerSide||1)*(.14+faultPulse*.12+Math.sin(stunP*Math.PI*14+index)*.03);});
      }
      if(rig?.augers){
        rig.augers.forEach((auger)=>{auger.rotation.z+=(auger.userData.crawlerSide||1)*Math.sin(stunP*Math.PI*14)*.15;});
      }
      actor.parts.crawlerFeelers.forEach((part,index)=>part.rotation.z+=(part.userData.crawlerSide||1)*Math.sin(stunP*Math.PI*12+index)*.15);
      // Re-solve all 6 legs via live 2-bone IK so sagging chassis keeps every leg bolted cleanly!
      actor.parts.crawlerLegSets.forEach((leg,index)=>{
        const twitch=Math.sin(stunP*Math.PI*14+index*1.3)*faultPulse;
        crawlerAnimatedAnkle.set(
          leg.ankle.x+leg.side*(.075+Math.abs(twitch)*.015),
          leg.ankle.y+Math.max(0,twitch)*.02,
          leg.ankle.z+(leg.rowIndex-1)*.03,
        );
        _solveCrawlerLeg(leg,chassisRig,crawlerAnimatedAnkle,.82,.65,0,leg.side*twitch*.08);
      });
      applyCrawlerMalfunctionEffects(actor,elapsed,.78+faultPulse*.22,false,1);
    }else if(actor.typeId===2||actor.id===2){
      const rig=actor.parts.brokenDrone,fault=Math.sin(stunP*Math.PI*12),flutter=Math.sin(stunP*Math.PI*20);
      // Crippled airframe drops cleanly onto its armored belly pod rolled onto its destroyed right side!
      actor.group.rotation.x=.09+fault*.014;
      actor.group.rotation.z=-.21+flutter*.02;
      actor.group.position.y=(actor.animationBaseY??0)-.30+Math.abs(flutter)*.01;
      if(rig){
        rig.workingRotor.rotation.y=rig.workingRotor.userData.baseRotation.y+elapsed*(2.4+Math.max(0,fault)*3.8);
        if(rig.leftDownwash)rig.leftDownwash.visible=false;
        rig.muzzleFlashes?.forEach((f)=>{f.visible=false;});
        rig.brokenHub.rotation.z+=fault*.16;rig.brokenBladeUpper.rotation.z+=flutter*.13;rig.brokenBladeLower.rotation.x-=fault*.12;
        rig.hangingCable.rotation.z+=fault*.18;rig.loosePlate.rotation.z-=Math.abs(flutter)*.16;rig.damagedTail.rotation.z+=fault*.1;
        actor.parts.head.rotation.z+=fault*.12;actor.parts.head.rotation.x+=.12;
        rig.eye.visible=fault>-.32;rig.faultLight.visible=flutter>.12;
        rig.workingThruster.scale.y*=.35+Math.max(0,fault)*.45;
      }
      applyCrawlerMalfunctionEffects(actor,elapsed,1.25,false,1);
      applyBrokenDroneBodyFailureEffects(actor,elapsed,1.05,false,1);
    }else if(actor.typeId===3||actor.id===3){
      animateGlowRatStunned(actor,elapsed,stunP);
    }else if(actor.typeId===4||actor.id===4){
      const rig=actor.parts.patrolBot,twitch=Math.sin(stunP*Math.PI*24+(actor.seed||0)),fault=.5+.5*Math.sin(stunP*Math.PI*10);
      actor.group.rotation.z=twitch*.022;
      actor.group.position.y=(actor.deathBaseY??actor.animationBaseY??0);
      // Pelvis drops cleanly into crouched malfunction while legs (children of pelvisRig!) bend knees with boots planted!
      if(actor.parts.body)actor.parts.body.position.y-=.14;
      if(rig?.upperTorsoRig){rig.upperTorsoRig.rotation.x+=.28+fault*.06;rig.upperTorsoRig.rotation.z+=twitch*.04;}
      if(actor.parts.head){actor.parts.head.rotation.x+=.34+twitch*.06;actor.parts.head.rotation.z+=twitch*.08;}
      actor.parts.legs.forEach((leg,idx)=>{leg.rotation.x-=.50;if(rig?.knees?.[idx])rig.knees[idx].rotation.x+=.98;if(rig?.feet?.[idx])rig.feet[idx].rotation.x-=.48;});
      if(actor.parts.arms[0]&&rig?.elbows?.[0]){
        actor.parts.arms[0].rotation.set(-.06+twitch*.04,.18,-.08,"YXZ");
        rig.elbows[0].rotation.set(-1.02,.28,.04,"YXZ");
      }
      if(rig?.weapon)rig.weapon.rotation.set(Math.PI*.38,.12,-.18,"YXZ");
      if(rig)solveHumanoidLeftArmIK(actor.group,rig.upperTorsoRig,actor.parts.arms[1],rig.elbows?.[1],rig.upperArmLen||.305,rig.foreArmLen||.285,rig.foregripAnchor);
      if(rig){
        rig.muzzle.visible=false;
        if(rig.scanLens)rig.scanLens.visible=Math.sin(stunP*Math.PI*18)>-.35;
        if(rig.rangefinderLens)rig.rangefinderLens.visible=Math.sin(stunP*Math.PI*14)>.2;
        if(rig.statusLed)rig.statusLed.visible=Math.sin(stunP*Math.PI*16)>.1;
      }
    }else if(actor.typeId===5||actor.id===5){
      const rig=actor.parts.rustGuard,twitch=Math.sin(stunP*Math.PI*20+(actor.seed||0)),fault=.5+.5*Math.sin(stunP*Math.PI*9);
      actor.group.rotation.z=twitch*.020;
      actor.group.position.y=(actor.deathBaseY??actor.animationBaseY??0);
      if(actor.parts.body)actor.parts.body.position.y-=.15;
      if(rig?.upperTorsoRig){rig.upperTorsoRig.rotation.x+=.28+fault*.06;rig.upperTorsoRig.rotation.z+=twitch*.035;}
      if(actor.parts.head){actor.parts.head.rotation.x+=.34+twitch*.05;actor.parts.head.rotation.z+=twitch*.06;}
      actor.parts.legs.forEach((leg,idx)=>{leg.rotation.x-=.52;if(rig?.knees?.[idx])rig.knees[idx].rotation.x+=1.02;if(rig?.feet?.[idx])rig.feet[idx].rotation.x-=.50;});
      if(rig?.shieldArm&&rig?.shieldElbow){
        // Heavy Tower Shield sags vertically downward toward the ground under its own iron weight!
        rig.shieldArm.rotation.set(-.18,-.10,.16,"YXZ");
        rig.shieldElbow.rotation.set(-1.38,-.16,0,"YXZ");
        if(rig.shield)rig.shield.rotation.set(Math.PI*.5,.18,0,"XYZ");
      }
      if(rig?.cleaverArm&&rig?.cleaverElbow){
        rig.cleaverArm.rotation.set(.10,-.14,-.22+twitch*.04,"YXZ");
        rig.cleaverElbow.rotation.set(-.45,0,0,"YXZ");
      }
      if(rig?.visor)rig.visor.visible=Math.sin(stunP*Math.PI*16)>-.3;
      rig?.exhaustFlaps?.forEach((flap)=>{flap.rotation.x-=.08+Math.abs(twitch)*.35;});
    }else if(actor.typeId===7||actor.id===7){
      const rig=actor.parts.shockSpider,twitch=Math.sin(stunP*Math.PI*28+(actor.seed||0)),fault=.5+.5*Math.sin(stunP*Math.PI*12);
      actor.group.rotation.z=twitch*.025;actor.group.rotation.x=.04+fault*.015;
      actor.group.position.y=(actor.deathBaseY??actor.animationBaseY??0)-arc*.09;
      if(actor.parts.body){actor.parts.body.position.y-=arc*.13;actor.parts.body.scale.y*=1-arc*.13;actor.parts.body.rotation.z+=twitch*.02;}
      if(actor.parts.head){actor.parts.head.position.y-=arc*.11;actor.parts.head.rotation.x+=arc*.16+twitch*.035;}
      rig?.legSets.forEach(({side,row,hip,knee,foot},index)=>{
        hip.rotation.z-=side*(arc*(.24+row*.035)+twitch*.035*(index%2?1:-1));
        hip.position.y-=arc*.05;knee.rotation.z+=side*arc*(.3+row*.025);foot.rotation.x-=arc*.2;
      });
      rig?.mandibles.forEach((mandible,index)=>{const side=mandible.userData.shockSpiderSide||1;mandible.rotation.y-=side*(arc*.18+twitch*.055*(index?1:-1));});
      actor.parts.glows.forEach((part,index)=>{part.visible=Math.sin(stunP*Math.PI*(18+index*.08)+index)>-.35;part.scale.multiplyScalar(.8+fault*.35);});
    }else{
      actor.group.rotation.z=arc*1.05;
      if(actor.flying)actor.group.position.y-=arc*.08;
      else actor.group.position.y=(actor.deathBaseY??actor.animationBaseY??0)-arc*.08;
    }
  }else if(actor.typeId===3||actor.id===3){
    actor.glowRatStunStartedAt=undefined;
    actor.glowRatStunLastElapsed=undefined;
  }
}

export function applyEnemyDeathPose(actor,time){
  const progress=THREE.MathUtils.clamp(time/(actor.deathDuration||1.2),0,1);
  if(actor.typeId===1||actor.id===1){
    const collapseDuration=actor.deathDuration||2.4,collapseProgress=THREE.MathUtils.clamp(time/collapseDuration,0,1),fadeProgress=THREE.MathUtils.clamp(time-collapseDuration,0,1);
    const collapse=THREE.MathUtils.smootherstep(collapseProgress,0,.78),fallSide=((actor.seed||.5)%1)>.5?1:-1;
    const twitch=Math.sin(time*26+(actor.seed||0))*Math.max(0,1-collapseProgress/.65);
    const rig=actor.parts.scrapCrawler;
    const chassisRig=rig?.chassisRig||actor.parts.body;
    actor.group.rotation.z=0;actor.group.rotation.x=0;actor.group.rotation.y=(actor.deathBaseRotationY||0)+fallSide*collapse*.045;actor.group.position.y=actor.deathBaseY||0;

    // Unified chassis drops smoothly onto underbelly skid runners as hydraulics bleed out
    if(chassisRig){
      resetPart(chassisRig);
      chassisRig.position.y-=collapse*.165;
      chassisRig.rotation.x+=collapse*.085;
      chassisRig.rotation.z+=fallSide*collapse*.055+twitch*.02;
      chassisRig.updateMatrix();
    }
    actor.parts.crawlerArmor.forEach((part)=>{resetPart(part);});
    actor.parts.crawlerPistons.forEach((part)=>{resetPart(part);part.scale.y*=1-collapse*.22;});
    if(actor.parts.head){
      resetPart(actor.parts.head);
      actor.parts.head.rotation.x+=collapse*.26+twitch*.03;
      actor.parts.head.rotation.z+=fallSide*collapse*.06;
    }
    if(rig?.mandibles){
      rig.mandibles.forEach((part)=>{resetPart(part);part.rotation.y+=(part.userData.crawlerSide||1)*collapse*.32;part.rotation.x+=collapse*.14;});
    }
    if(rig?.turbineFan){
      rig.turbineFan.rotation.z=(actor.crawlerTurbineAngle||0)+time*(3.5*(1-collapse));
    }
    if(rig?.exhaustFlaps){
      rig.exhaustFlaps.forEach((flap)=>{flap.rotation.x=-.04*(1-collapse);});
    }
    // All 6 legs splay outward naturally via live 2-bone IK — staying 100% bolted to the sinking chassis!
    actor.parts.crawlerLegSets.forEach((leg)=>{
      const foreAft=(leg.rowIndex-1)*.11;
      crawlerAnimatedAnkle.set(
        leg.ankle.x+leg.side*(.16+leg.rowIndex*.02)*collapse,
        THREE.MathUtils.lerp(leg.ankle.y,.035,collapse),
        leg.ankle.z+foreAft*collapse,
      );
      _solveCrawlerLeg(leg,chassisRig,crawlerAnimatedAnkle,THREE.MathUtils.lerp(1.0,.38,collapse),THREE.MathUtils.lerp(.42,.92,collapse),0,leg.side*.22*collapse);
    });

    const visibility=1-fadeProgress;applyCrawlerMalfunctionEffects(actor,time,.75+Math.sin(Math.min(1,collapseProgress)*Math.PI)*.25,true,visibility);
    if(fadeProgress>0)actor.group.traverse((child)=>{if(child.isMesh&&child.material&&!child.userData.crawlerDamageFx){child.material.transparent=true;child.material.opacity=(child.userData.baseOpacity??1)*visibility;}});
    // Power down the 5 optics smoothly before the chassis dissolves
    const eyeFade=1-THREE.MathUtils.smootherstep(collapseProgress,.08,1);
    actor.parts.crawlerEyes.forEach((eye)=>{
      const opacity=Math.min(visibility,eyeFade);
      eye.visible=opacity>.001;
      eye.material.transparent=true;
      eye.material.opacity=(eye.userData.baseOpacity??1)*opacity;
      eye.scale.copy(eye.userData.baseScale).multiplyScalar(.62+.38*eyeFade);
    });
    return time>=collapseDuration+1;
  }
  if(actor.typeId===2||actor.id===2){
    const duration=actor.deathDuration||2.4,p=THREE.MathUtils.clamp(time/duration,0,1),rig=actor.parts.brokenDrone;
    const fail=THREE.MathUtils.smootherstep(p,0,.32),fall=THREE.MathUtils.smootherstep(p,.12,.68),impact=THREE.MathUtils.smootherstep(p,.62,.86),fade=1-THREE.MathUtils.smootherstep(p,.74,1);
    const bounce=Math.sin(THREE.MathUtils.clamp((p-.62)/.22,0,1)*Math.PI)*(1-impact)*.12;
    const fallSide=-1,startY=(actor.deathBaseY??0)+.78;
    actor.group.position.y=THREE.MathUtils.lerp(startY,-.32,fall)+bounce;
    actor.group.rotation.x=fail*.22-impact*.08;
    actor.group.rotation.z=fallSide*(.11+fail*.14+fall*.22+impact*.08);
    actor.group.rotation.y=(actor.deathBaseRotationY||0)+fallSide*(fail*.75+fall*2.2);
    if(actor.baseScale)actor.group.scale.copy(actor.baseScale);
    [actor.parts.body,actor.parts.head,...actor.parts.weapons].forEach((part)=>part&&resetPart(part));
    if(rig){
      [rig.intactWing,rig.workingRotor,rig.brokenHub,rig.brokenBladeUpper,rig.brokenBladeLower,rig.brokenShard,rig.hangingCable,rig.workingThruster,rig.deadThruster,
        rig.intactTail,rig.damagedTail,rig.reactor,rig.reactorRing,rig.antenna,rig.loosePlate].forEach((part)=>part&&resetPart(part));
      if(rig.leftDownwash)rig.leftDownwash.visible=false;
      rig.muzzleFlashes?.forEach((f)=>{f.visible=false;});
      const sputter=Math.max(0,Math.sin(time*24))*(1-fall),remainingSpin=(actor.brokenDroneRotorAngle||0)+duration*16*(p-.42*p*p);
      rig.workingRotor.rotation.y=remainingSpin;
      rig.intactWing.rotation.z-=fail*.12+impact*.1;
      rig.brokenHub.rotation.z+=Math.sin(time*18)*fail*.15+impact*.38;
      rig.brokenBladeUpper.rotation.z+=Math.sin(time*22)*fail*.18+impact*.52;
      rig.brokenBladeLower.rotation.x-=Math.sin(time*17)*fail*.15+impact*.28;
      rig.brokenShard.rotation.z+=impact*.24;rig.hangingCable.rotation.z+=Math.sin(time*12)*fail*.22+impact*.35;
      rig.loosePlate.rotation.z-=Math.abs(Math.sin(time*20))*fail*.2+impact*.55;rig.damagedTail.rotation.z+=Math.sin(time*15)*fail*.12+impact*.35;
      rig.workingThruster.scale.y*=Math.max(.02,.25+sputter*.75)*(1-impact*.9);
      rig.reactor.rotation.y+=time*(5-4*p);rig.reactorRing.rotation.z+=time*(8-6*p);
      rig.eye.visible=fade>.01&&Math.sin(time*(18+fail*18))>-THREE.MathUtils.lerp(.9,.1,p);
      rig.faultLight.visible=fade>.04&&Math.sin(time*31)>.22;
      rig.barrageBarrels.forEach((barrel,index)=>{barrel.position.z-=impact*(.04+index*.015);});
    }
    actor.group.traverse((child)=>{
      if(!child.isMesh||!child.material||child.userData.crawlerDamageFx||child.userData.enemyVisualFx)return;
      child.material.transparent=true;
      child.material.opacity=(child.userData.baseOpacity??1)*fade;
    });
    applyCrawlerMalfunctionEffects(actor,time,1.4,true,fade);
    applyBrokenDroneBodyFailureEffects(actor,time,1.35,true,fade);
    return p>=1;
  }
  if(actor.typeId===3||actor.id===3)return animateGlowRatDeath(actor,time);
  if(actor.typeId===4||actor.id===4){
    const duration=actor.deathDuration||2.4,p=THREE.MathUtils.clamp(time/duration,0,1),rig=actor.parts.patrolBot;
    const buckle=THREE.MathUtils.smootherstep(p,0,.35),fall=THREE.MathUtils.smootherstep(p,.18,.68),fade=1-THREE.MathUtils.smootherstep(p,.74,1);
    const twitch=Math.sin(time*24+(actor.seed||0))*Math.max(0,1-p/.55);
    if(actor.baseScale)actor.group.scale.copy(actor.baseScale);
    resetPart(actor.parts.body);resetPart(actor.parts.head);
    if(rig?.upperTorsoRig)resetPart(rig.upperTorsoRig);
    rig?.elbows?.forEach(resetPart);rig?.hands?.forEach(resetPart);rig?.knees?.forEach(resetPart);rig?.feet?.forEach(resetPart);
    actor.parts.legs.forEach(resetPart);actor.parts.arms.forEach(resetPart);actor.parts.weapons.forEach(resetPart);
    actor.group.position.y=(actor.deathBaseY??0)+THREE.MathUtils.lerp(0,.16,fall);
    actor.group.rotation.y=actor.deathBaseRotationY||0;
    actor.group.rotation.x=-fall*1.48; // Heavy mechanical topple backward onto back/pack!
    actor.group.rotation.z=twitch*.02+fall*.08;
    if(actor.parts.body)actor.parts.body.position.y-=buckle*.14*(1-fall*.75);
    actor.parts.legs.forEach((leg,idx)=>{
      leg.rotation.x-=buckle*.55*(1-fall*.7);
      if(rig?.knees?.[idx])rig.knees[idx].rotation.x+=buckle*1.05*(1-fall*.65)+fall*.22;
      if(rig?.feet?.[idx])rig.feet[idx].rotation.x-=buckle*.48*(1-fall*.7);
    });
    if(rig?.upperTorsoRig)rig.upperTorsoRig.rotation.x+=buckle*.22-fall*.18;
    if(actor.parts.head)actor.parts.head.rotation.x+=buckle*.28-fall*.22+twitch*.05;
    if(actor.parts.arms[0]&&rig?.elbows?.[0]){
      actor.parts.arms[0].rotation.set(-.22+fall*.35,-.20,-.12-fall*.28);
      rig.elbows[0].rotation.set(-1.05+fall*.55,-.15,0);
    }
    if(actor.parts.arms[1]&&rig?.elbows?.[1]){
      actor.parts.arms[1].rotation.set(-.18+fall*.28,.22,.14+fall*.32);
      rig.elbows[1].rotation.set(-.82+fall*.42,.12,0);
    }
    if(rig){
      rig.muzzle.visible=false;
      const aliveLight=p<.45&&Math.sin(time*22)>-.2;
      if(rig.scanLens)rig.scanLens.visible=aliveLight;
      if(rig.rangefinderLens)rig.rangefinderLens.visible=false;
      if(rig.statusLed)rig.statusLed.visible=aliveLight;
    }
    actor.group.traverse((child)=>{if(child.isMesh&&child.material&&!child.userData.enemyVisualFx){child.material.transparent=true;child.material.opacity=(child.userData.baseOpacity??1)*fade;}});
    return p>=1;
  }
  if(actor.typeId===5||actor.id===5){
    const duration=actor.deathDuration||2.4,p=THREE.MathUtils.clamp(time/duration,0,1),rig=actor.parts.rustGuard;
    const buckle=THREE.MathUtils.smootherstep(p,0,.38),fall=THREE.MathUtils.smootherstep(p,.20,.72),fade=1-THREE.MathUtils.smootherstep(p,.76,1);
    const twitch=Math.sin(time*20+(actor.seed||0))*Math.max(0,1-p/.52);
    if(actor.baseScale)actor.group.scale.copy(actor.baseScale);
    resetPart(actor.parts.body);resetPart(actor.parts.head);
    if(rig?.upperTorsoRig)resetPart(rig.upperTorsoRig);
    if(rig?.cleaverElbow)resetPart(rig.cleaverElbow);
    if(rig?.shieldElbow)resetPart(rig.shieldElbow);
    rig?.knees?.forEach(resetPart);rig?.feet?.forEach(resetPart);
    actor.parts.legs.forEach(resetPart);actor.parts.arms.forEach(resetPart);actor.parts.weapons.forEach(resetPart);
    actor.group.position.y=(actor.deathBaseY??0)+THREE.MathUtils.lerp(0,.20,fall);
    actor.group.rotation.y=actor.deathBaseRotationY||0;
    actor.group.rotation.x=fall*1.46; // Heavy forward juggernaut faceplant crash onto shield & armor!
    actor.group.rotation.z=twitch*.02-fall*.10;
    if(actor.parts.body)actor.parts.body.position.y-=buckle*.16*(1-fall*.7);
    actor.parts.legs.forEach((leg,idx)=>{
      leg.rotation.x-=buckle*.58*(1-fall*.7);
      if(rig?.knees?.[idx])rig.knees[idx].rotation.x+=buckle*1.12*(1-fall*.68)+fall*.18;
      if(rig?.feet?.[idx])rig.feet[idx].rotation.x-=buckle*.52*(1-fall*.7);
    });
    if(rig?.upperTorsoRig)rig.upperTorsoRig.rotation.x+=buckle*.26;
    if(actor.parts.head)actor.parts.head.rotation.x+=buckle*.24+twitch*.04;
    if(rig?.shieldArm&&rig?.shieldElbow){
      rig.shieldArm.rotation.set(-.22+fall*.35,-.14,.25+fall*.35,"YXZ");
      rig.shieldElbow.rotation.set(-1.10+fall*.45,-.12,0,"YXZ");
    }
    if(rig?.cleaverArm&&rig?.cleaverElbow){
      rig.cleaverArm.rotation.set(-.18+fall*.42,-.18,-.22-fall*.38,"YXZ");
      rig.cleaverElbow.rotation.set(-.65+fall*.35,0,0,"YXZ");
    }
    if(rig){
      const emberFade=Math.max(0,1-p*1.9);
      if(rig.furnace?.material?.emissiveIntensity!==undefined)rig.furnace.material.emissiveIntensity=1.2*emberFade;
      if(rig.visor)rig.visor.visible=p<.42&&Math.sin(time*20)>-.2;
    }
    actor.group.traverse((child)=>{if(child.isMesh&&child.material&&!child.userData.enemyVisualFx){child.material.transparent=true;child.material.opacity=(child.userData.baseOpacity??1)*fade;}});
    return p>=1;
  }
  if(actor.typeId===7||actor.id===7)return animateShockSpiderDeath(actor,time);
  actor.group.rotation.z=Math.min(Math.PI*.52,time*2.25);actor.group.rotation.y=(actor.deathBaseRotationY||0)+time*(actor.flying?5:.7);
  actor.group.position.y=Math.max(0,(actor.deathBaseY||0)-time*2.3);
  if(time>.55){const fade=Math.max(0,1-(time-.55)/.65),shrink=Math.exp(-(time-.55)*2.2);if(actor.baseScale)actor.group.scale.copy(actor.baseScale).multiplyScalar(shrink);actor.group.traverse((child)=>{if(child.isMesh&&child.material){child.material.transparent=true;child.material.opacity=Math.min(child.userData.baseOpacity??child.material.opacity,fade);}});}
  return progress>=1;
}
