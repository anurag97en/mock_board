// Immersive 3D interview room (Three.js, no downloaded assets — everything is built from shapes,
// so it loads instantly and works offline).
//  - Every board member is a distinct stylised 3D figure; so is the candidate.
//  - The camera cuts to whoever is talking: over the candidate's shoulder onto the member asking,
//    then a reverse shot onto the candidate while they answer.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const UP = new THREE.Vector3(0, 1, 0);
const SEAT_Z = -1.85, TABLE_Z = -1.25, CAND_Z = 1.55;
const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0, ...opts });

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Capsule between two points (arms, legs).
function limb(a, b, r, m) {
  const len = a.distanceTo(b);
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, 10);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
  mesh.castShadow = true;
  return mesh;
}

/* ============================== a seated person ============================== */
class Person {
  constructor(spec, { facing = 1, showLegs = false } = {}) {
    this.spec = spec;
    this.root = new THREE.Group();
    this.mouthOpen = 0; this.blinkT = 1 + Math.random() * 3; this.blink = 0;
    this.lookYaw = 0; this.lookPitch = 0; this.nod = 0;
    this.phase = Math.random() * 10;
    const s = spec, skin = mat(s.skin), cloth = mat(s.color), accent = mat(s.accent, { roughness: 0.6 });
    const female = s.sex === 'f', senior = s.age === 'senior';
    const W = female ? 0.19 : 0.21;

    // torso (breathing group)
    this.torso = new THREE.Group(); this.root.add(this.torso);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(W, 0.34, 6, 16), cloth);
    body.scale.set(1, 1, 0.68); body.position.y = 0.82; body.castShadow = true; this.torso.add(body);
    // shoulders: ends stop where the arms join, so there are no lumps sticking out
    const sh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, W * 1.55, 6, 14), cloth);
    sh.rotation.z = Math.PI / 2; sh.scale.set(1, 1, 0.8); sh.position.set(0, 1.03, 0); sh.castShadow = true; this.torso.add(sh);

    // outfit details
    const front = (geo, m, y, z = 0.145) => { const x = new THREE.Mesh(geo, m); x.position.set(0, y, z); this.torso.add(x); return x; };
    if (s.outfit === 'bandhgala') {
      front(new THREE.BoxGeometry(0.012, 0.42, 0.01), accent, 0.84);
      for (let i = 0; i < 5; i++) front(new THREE.SphereGeometry(0.011, 8, 6), accent, 1.0 - i * 0.085, 0.152);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.05, 16, 1, true), cloth);
      collar.position.y = 1.12; this.torso.add(collar);
    } else if (s.outfit === 'suit' || s.outfit === 'jacket' || s.outfit === 'blazer') {
      const v = new THREE.Shape(); v.moveTo(-0.075, 0.12); v.lineTo(0.075, 0.12); v.lineTo(0, -0.12); v.lineTo(-0.075, 0.12);
      front(new THREE.ShapeGeometry(v), mat(s.outfit === 'jacket' ? '#efe8d8' : '#f4f1ea'), 0.98, 0.143);
      if (s.outfit === 'suit') front(new THREE.BoxGeometry(0.03, 0.2, 0.01), accent, 0.95, 0.147);
      if (s.outfit === 'blazer') front(new THREE.TorusGeometry(0.05, 0.008, 6, 16, Math.PI), accent, 1.0, 0.15).rotation.z = Math.PI;
    } else if (s.outfit === 'saree') {
      const pallu = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.62, 0.02), accent);
      pallu.position.set(-0.03, 0.86, 0.14); pallu.rotation.z = -0.55; this.torso.add(pallu);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.02), accent);
      back.position.set(-0.13, 0.85, -0.12); back.rotation.z = 0.15; this.torso.add(back);
    } else if (s.outfit === 'kurta') {
      front(new THREE.BoxGeometry(0.01, 0.2, 0.01), accent, 1.0);
      const shawl = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 24, Math.PI), mat('#8a5a3a'));
      shawl.rotation.x = Math.PI / 2 + 0.2; shawl.position.set(0, 1.05, 0.02); this.torso.add(shawl);
    }

    // arms: board members rest their forearms on the table top (which is at y≈0.80 in their space);
    // the candidate rests both hands together on the lap.
    const sc = female ? 0.97 : 1; // the figure is scaled by this, so table heights are divided by it
    const cuffM = ['suit', 'jacket', 'blazer', 'bandhgala'].includes(s.outfit) ? mat('#f1ece2') : cloth;
    for (const sx of [-1, 1]) {
      const shoulder = new THREE.Vector3(sx * (W + 0.045), 1.01, 0);
      const elbow = showLegs ? new THREE.Vector3(sx * (W + 0.06), 0.76, 0.1) : new THREE.Vector3(sx * (W + 0.08), 0.865 / sc, 0.24);
      const hand = showLegs ? new THREE.Vector3(sx * 0.07, 0.64, 0.36) : new THREE.Vector3(sx * 0.13, 0.84 / sc, 0.52);
      this.torso.add(limb(shoulder, elbow, 0.056, cloth));
      this.torso.add(limb(elbow, hand, 0.048, cloth));
      // cuff + hand (a rounded mitt with a thumb)
      const dir = hand.clone().sub(elbow).normalize();
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 14), cuffM);
      cuff.position.copy(hand).addScaledVector(dir, -0.02); cuff.quaternion.setFromUnitVectors(UP, dir); this.torso.add(cuff);
      const h = new THREE.Group(); h.position.copy(hand).addScaledVector(dir, 0.04); h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 10), skin); palm.scale.set(1.05, 0.55, 1.25); h.add(palm);
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.03, 4, 8), skin);
      thumb.position.set(-sx * 0.035, 0.008, -0.005); thumb.rotation.set(Math.PI / 2, 0, -sx * 0.6); h.add(thumb);
      h.traverse((o) => { o.castShadow = true; });
      this.torso.add(h);
      if (sx === 1) this.writingHand = h;
    }

    // legs (only visible for the candidate)
    if (showLegs) {
      const trouser = mat(female ? '#2e2a33' : '#22252c');
      for (const sx of [-1, 1]) {
        const hip = new THREE.Vector3(sx * 0.1, 0.5, 0.02), knee = new THREE.Vector3(sx * 0.12, 0.5, 0.42), ankle = new THREE.Vector3(sx * 0.12, 0.08, 0.46);
        this.root.add(limb(hip, knee, 0.075, trouser), limb(knee, ankle, 0.06, trouser));
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.22), mat('#141414', { roughness: 0.4 }));
        shoe.position.set(sx * 0.12, 0.03, 0.52); this.root.add(shoe);
      }
    }

    // neck + head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.12, 12), skin);
    neck.position.y = 1.15; this.torso.add(neck);
    this.head = new THREE.Group(); this.head.position.y = 1.31; this.torso.add(this.head);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.125, 24, 20), skin);
    face.scale.set(0.9, 1.08, 0.97); face.castShadow = true; this.head.add(face);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), skin);
      ear.scale.set(0.5, 1, 0.8); ear.position.set(sx * 0.112, 0, 0); this.head.add(ear);
    }
    // nose: a soft rounded bridge and tip instead of a cone
    const bridgeN = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.034, 4, 12), skin);
    bridgeN.scale.set(1, 1, 0.75); bridgeN.position.set(0, 0.006, 0.115); bridgeN.rotation.x = -0.32; this.head.add(bridgeN);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 16, 12), skin);
    tip.scale.set(1.25, 0.85, 0.85); tip.position.set(0, -0.015, 0.124); this.head.add(tip);
    for (const sx of [-1, 1]) { // nostril wings
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), skin);
      wing.position.set(sx * 0.013, -0.019, 0.117); this.head.add(wing);
    }

    // eyes: white, coloured iris, pupil and a catch-light, under skin-coloured upper lids that blink
    const white = mat('#f3eee6', { roughness: 0.25 }), iris = mat('#4a2e1c', { roughness: 0.3 }), pupil = mat('#0b0807', { roughness: 0.2 });
    const shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const lidM = mat(new THREE.Color(s.skin).multiplyScalar(0.8)); // lids face up and catch more light, so a touch darker
    this.lids = [];
    for (const sx of [-1, 1]) {
      // the face surface at eye height is at z≈0.110; the eye sits just proud of it
      const eye = new THREE.Group(); eye.position.set(sx * 0.043, 0.026, 0.104); this.head.add(eye);
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.02, 18, 14), white); e.scale.set(1.2, 0.82, 0.6); eye.add(e);
      const ir = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 16, 12), iris); ir.scale.set(1, 1, 0.45); ir.position.z = 0.0105; eye.add(ir);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 12, 10), pupil); pu.scale.set(1, 1, 0.4); pu.position.z = 0.0142; eye.add(pu);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.0019, 8, 6), shine); hl.position.set(sx * -0.003 + 0.003, 0.004, 0.0158); eye.add(hl);
      // upper lid: a cap over the top of the eye; rotating it forward closes the eye
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0215, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), lidM);
      lid.scale.set(1.2, 0.85, 0.6); lid.rotation.x = -0.15; eye.add(lid); this.lids.push(lid);
      // lower lid line
      const low = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0022, 6, 18, Math.PI), lidM);
      low.scale.set(1.2, 0.5, 1); low.rotation.set(0, 0, Math.PI); low.position.set(0, -0.004, 0.006); eye.add(low);
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0042, 0.04, 4, 8), mat(senior ? '#a8a39a' : '#2a1d17', { roughness: 0.95 }));
      brow.rotation.z = Math.PI / 2 + sx * 0.1; brow.scale.set(1, 1, 0.6); brow.position.set(sx * 0.044, 0.06, 0.11); this.head.add(brow);
    }
    this.eyes = { scale: { y: 1 } }; // kept for compatibility; blinking now moves the lids

    // mouth: upper and lower lip; the lower lip and jaw drop while talking to show a dark mouth and teeth
    const lipM = mat(female ? '#9a4a48' : '#7a4434', { roughness: 0.55 });
    // thin, tapered lips that meet when the mouth is closed
    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 8), lipM);
    upper.scale.set(1.0, 0.22, 0.32); upper.position.set(0, -0.0575, 0.111); this.head.add(upper);
    this.lowerLip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 8), lipM);
    this.lowerLip.scale.set(1.0, 0.3, 0.34); this.lowerLip.position.set(0, -0.0645, 0.109); this.head.add(this.lowerLip);
    this.mouth = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), mat('#2a0f0c', { roughness: 0.7 }));
    this.mouth.scale.set(1.05, 0.05, 0.35); this.mouth.position.set(0, -0.062, 0.104); this.head.add(this.mouth);
    this.teeth = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.007, 0.006), mat('#f2eee6', { roughness: 0.3 }));
    this.teeth.position.set(0, -0.0605, 0.108); this.teeth.visible = false; this.head.add(this.teeth);
    this.lip = { scale: { y: 1 } }; // compatibility

    if (s.mustache) {
      // moustache: two tapered halves following the upper lip
      const mm = mat(senior ? '#cfcac2' : '#1f1611', { roughness: 0.95 });
      for (const sx of [-1, 1]) {
        const half = new THREE.Mesh(new THREE.SphereGeometry(0.016, 14, 8), mm);
        half.scale.set(1.3, 0.42, 0.55); half.position.set(sx * 0.014, -0.044, 0.116); half.rotation.z = sx * -0.22; this.head.add(half);
      }
    }
    if (s.bindi) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 12, 8), mat('#b3121e', { roughness: 0.4 }));
      b.scale.set(1, 1, 0.35); b.position.set(0, 0.07, 0.104); this.head.add(b); // on the forehead, not floating in front of it
    }
    if (s.glasses) {
      const gm = mat('#1c1c1c', { roughness: 0.3, metalness: 0.4 });
      for (const sx of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.004, 6, 20), gm);
        ring.position.set(sx * 0.043, 0.027, 0.122); this.head.add(ring);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.11), gm);
        arm.position.set(sx * 0.083, 0.03, 0.065); this.head.add(arm);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.004, 0.004), gm);
      bridge.position.set(0, 0.03, 0.124); this.head.add(bridge);
    }

    // hair
    const hairColor = s.hair.startsWith('grey') || s.hair === 'bald' ? '#c4c0b8' : '#16110e';
    const hm = mat(hairColor, { roughness: 0.95, side: THREE.DoubleSide }); // two-sided: no light strip where the inside of the hair shows
    const cap = (theta, sc = 1.06) => {
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.128, 24, 14, 0, Math.PI * 2, 0, theta), hm);
      h.scale.set(0.94 * sc, 1.1 * sc, 1.0 * sc); h.rotation.x = -0.35; h.position.set(0, 0.012, -0.012); this.head.add(h); return h;
    };
    if (s.hair === 'short' || s.hair === 'side') { const c = cap(1.25); if (s.hair === 'side') c.rotation.z = 0.12; }
    if (s.hair === 'grey') cap(1.05);
    if (s.hair === 'bald') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 24, Math.PI * 1.3), hm);
      ring.rotation.set(Math.PI / 2, 0, Math.PI * 0.85); ring.position.set(0, 0.0, -0.02); this.head.add(ring);
    }
    if (s.hair === 'bun' || s.hair === 'greybun' || s.hair === 'long') {
      cap(1.45, 1.07);
      if (s.hair === 'long') {
        // hair falling behind the shoulders: rounded, and kept behind the ears so it doesn't frame the face like a helmet
        const back = new THREE.Mesh(new THREE.SphereGeometry(0.118, 20, 16), hm);
        back.scale.set(0.95, 1.45, 0.5); back.position.set(0, -0.1, -0.075); this.head.add(back);
      } else {
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 12), hm);
        bun.position.set(0, -0.01, -0.14); this.head.add(bun);
      }
    }
    this.root.scale.setScalar(female ? 0.97 : 1);
    this.root.rotation.y = facing === 1 ? 0 : Math.PI;
  }

  headWorld(v = new THREE.Vector3()) { return this.head.getWorldPosition(v); }

  // talk: 0..1 loudness; lookAt: world position to face; writing: listening & taking notes
  update(dt, t, { talk = 0, lookAt = null, writing = false } = {}) {
    // breathing
    this.torso.scale.y = 1 + Math.sin(t * 1.6 + this.phase) * 0.006;
    // blink: the upper lids sweep down and back up over ~0.16 s
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blink = 0.16; this.blinkT = 2.5 + Math.random() * 4; }
    if (this.blink > 0) this.blink -= dt;
    const closed = this.blink > 0 ? Math.sin((1 - this.blink / 0.16) * Math.PI) : 0;
    for (const lid of this.lids) lid.rotation.x = -0.15 + closed * 1.45;
    // mouth: the lower lip and jaw drop with loudness; teeth show when open
    this.mouthOpen += (talk - this.mouthOpen) * Math.min(1, dt * 16);
    const o = this.mouthOpen;
    this.lowerLip.position.y = -0.0645 - o * 0.016;
    this.mouth.scale.y = 0.05 + o * 0.42;
    this.mouth.position.y = -0.062 - o * 0.007;
    this.teeth.visible = o > 0.18;
    // head: face the target + a small nod while talking
    let yaw = 0, pitch = 0;
    if (lookAt) {
      const p = this.headWorld(new THREE.Vector3());
      const local = this.root.worldToLocal(lookAt.clone());
      const here = this.root.worldToLocal(p.clone());
      const d = local.sub(here);
      yaw = Math.atan2(d.x, d.z); pitch = -Math.atan2(d.y, Math.hypot(d.x, d.z));
      yaw = Math.max(-0.9, Math.min(0.9, yaw)); pitch = Math.max(-0.35, Math.min(0.35, pitch));
    }
    const k = Math.min(1, dt * 4);
    this.lookYaw += (yaw - this.lookYaw) * k; this.lookPitch += (pitch - this.lookPitch) * k;
    const nod = talk > 0.05 ? Math.sin(t * 5.3 + this.phase) * 0.035 : 0;
    this.head.rotation.set(this.lookPitch + nod, this.lookYaw, Math.sin(t * 0.7 + this.phase) * 0.02);
    // taking notes
    if (this.writingHand) {
      const base = this.writingHand.userData.base || (this.writingHand.userData.base = this.writingHand.position.clone());
      this.writingHand.position.x = base.x + (writing ? Math.sin(t * 9 + this.phase) * 0.012 : 0);
      this.writingHand.position.z = base.z + (writing ? Math.cos(t * 4 + this.phase) * 0.01 : 0);
    }
  }
}

/* ============================== furniture & room ============================== */
function chair(highBack, color) {
  const g = new THREE.Group(), m = mat(color, { roughness: 0.6 }), metal = mat('#2a2a2a', { roughness: 0.4, metalness: 0.5 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.48), m); seat.position.y = 0.46; g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, highBack ? 0.85 : 0.55, 0.08), m);
  back.position.set(0, highBack ? 0.92 : 0.77, -0.24); g.add(back);
  for (const [x, z] of [[-0.21, -0.2], [0.21, -0.2], [-0.21, 0.2], [0.21, 0.2]]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 8), metal); l.position.set(x, 0.22, z); g.add(l);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function painting(kind) {
  return canvasTex(512, 320, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h);
    const pal = {
      river: ['#f3d9a8', '#e9b77a', '#6f8fa8', '#2f5f84'], sand: ['#f6dcae', '#e8a868', '#c48a4e', '#7a4a2a'],
      fields: ['#dff0f4', '#b7d8c4', '#7fae6a', '#3e6e3a'], tea: ['#e9eef2', '#c9d7cf', '#5d8b5a', '#2f5a36'], hills: ['#f4e3c3', '#d9b48a', '#8a7a6a', '#4f4a52'],
    }[kind] || ['#eee', '#ccc', '#999', '#555'];
    sky.addColorStop(0, pal[0]); sky.addColorStop(1, pal[1]); c.fillStyle = sky; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,240,200,0.9)'; c.beginPath(); c.arc(w * 0.72, h * 0.3, 26, 0, Math.PI * 2); c.fill();
    c.fillStyle = pal[2]; c.beginPath(); c.moveTo(0, h * 0.62);
    for (let x = 0; x <= w; x += 32) c.lineTo(x, h * 0.55 + Math.sin(x / 50) * 18); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    c.fillStyle = pal[3]; c.beginPath(); c.moveTo(0, h * 0.8);
    for (let x = 0; x <= w; x += 20) c.lineTo(x, h * 0.76 + Math.sin(x / 33 + 1) * 8); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    if (kind === 'river' || kind === 'sand') { // a boat
      c.fillStyle = '#3a2a1e'; c.beginPath(); c.moveTo(w * 0.3, h * 0.85); c.lineTo(w * 0.42, h * 0.85); c.lineTo(w * 0.4, h * 0.88); c.lineTo(w * 0.32, h * 0.88); c.fill();
      c.fillRect(w * 0.355, h * 0.72, 3, h * 0.13);
    }
  });
}

function plaque(lines, { w = 512, h = 128, bg = '#3b2a1d', fg = '#f2dfb1', size = 44 } = {}) {
  return canvasTex(w, h, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.strokeStyle = fg; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => {
      c.font = `${i === 0 ? 600 : 400} ${i === 0 ? size : size * 0.62}px "Tiro Devanagari Hindi", "Noto Serif Devanagari", Georgia, serif`;
      c.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 0.95);
    });
  });
}

function flag() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.0, 8), mat('#c9a45c', { metalness: 0.6, roughness: 0.3 }));
  pole.position.y = 1.0; g.add(pole);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 16), mat('#2a2a2a')); base.position.y = 0.04; g.add(base);
  const tex = canvasTex(300, 200, (c, w, h) => {
    c.fillStyle = '#FF9933'; c.fillRect(0, 0, w, h / 3); c.fillStyle = '#ffffff'; c.fillRect(0, h / 3, w, h / 3);
    c.fillStyle = '#138808'; c.fillRect(0, (2 * h) / 3, w, h / 3);
    c.strokeStyle = '#000080'; c.lineWidth = 2.5; c.beginPath(); c.arc(w / 2, h / 2, h / 7, 0, Math.PI * 2); c.stroke();
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w / 2 + Math.cos(a) * h / 7, h / 2 + Math.sin(a) * h / 7); c.stroke(); }
  });
  const geo = new THREE.PlaneGeometry(0.6, 0.4, 16, 4);
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9 }));
  cloth.position.set(0.31, 1.72, 0); g.add(cloth);
  g.userData.cloth = cloth;
  return g;
}

/* ============================== the scene ============================== */
export class BoardRoom3D {
  constructor(container, room, { candidate = { sex: 'm' }, lang = 'en', quality = 'auto' } = {}) {
    this.container = container; this.room = room; this.lang = lang;
    const mobile = matchMedia('(max-width: 700px), (pointer: coarse)').matches;
    this.hq = quality === 'high' || (quality === 'auto' && !mobile);
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio || 1, this.hq ? 2 : 1.5));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = this.hq; r.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(r.domElement);
    r.domElement.setAttribute('aria-hidden', 'true');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(room.wall).multiplyScalar(0.35);
    this.scene.fog = new THREE.Fog(this.scene.background, 9, 16);
    // Soft, even studio light from every direction (generated, no download), so faces and cloth
    // get gentle shading instead of flat colour.
    const pmrem = new THREE.PMREMGenerator(r);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; pmrem.dispose();
    this.scene.environment = this.envTex; this.scene.environmentIntensity = 0.35;
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 40);

    this.buildRoom();
    this.buildBoard();
    this.buildCandidate(candidate);

    this.shot = 'wide'; this.focusId = null; this.speakingId = null; this.answering = false;
    this.micLevel = () => 0;
    this.camPos = new THREE.Vector3(1.25, 2.3, 4.9); this.camLook = new THREE.Vector3(0.1, 0.95, -1.5); this.camFov = 40;
    this.camera.position.copy(this.camPos);
    this.clock = new THREE.Clock();

    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(container); this.resize();
    this.onVis = () => { if (!document.hidden) this.clock.getDelta(); };
    document.addEventListener('visibilitychange', this.onVis);
    this.running = true;
    const loop = () => { if (!this.running) return; this.raf = requestAnimationFrame(loop); if (!document.hidden) this.frame(); };
    loop();
  }

  buildRoom() {
    const { scene, room } = this;
    const W = 9, D = 10, H = 3.6, backZ = -3.3, frontZ = backZ + D;
    // light
    scene.add(new THREE.HemisphereLight(room.light, '#3a2c22', 0.9));
    const key = new THREE.DirectionalLight('#fff3e0', 1.5);
    key.position.set(1.5, 3.4, 2.5); key.target.position.set(0, 0.8, -1.4);
    key.castShadow = this.hq; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 3, bottom: -2, near: 0.5, far: 10 });
    key.shadow.bias = -0.0008; scene.add(key, key.target);
    for (const x of [-2.4, 0, 2.4]) { const p = new THREE.PointLight(room.light, 0.9, 6, 1.6); p.position.set(x, H - 0.4, -1.4); scene.add(p); }
    const fill = new THREE.PointLight('#cfe0ff', 0.35, 8); fill.position.set(0, 2, 3); scene.add(fill);
    // soft front light on the candidate's face (they face the board, away from the key light)
    const face = new THREE.SpotLight('#ffe8cc', 2.2, 6, 0.6, 0.7, 1.2);
    face.position.set(-0.6, 2.3, -0.4); face.target.position.set(0, 1.15, CAND_Z); scene.add(face, face.target);

    // floor: carpet with a wooden border
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat('#4a3022', { roughness: 0.6 }));
    floor.rotation.x = -Math.PI / 2; floor.position.z = backZ + D / 2; floor.receiveShadow = true; scene.add(floor);
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(W - 1.6, D - 3), mat(room.carpet, { roughness: 1 }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.004, backZ + D / 2 - 0.3); rug.receiveShadow = true; scene.add(rug);
    const rugEdge = new THREE.Mesh(new THREE.RingGeometry(0, 0, 4), mat(room.accent)); rugEdge.visible = false; scene.add(rugEdge);

    // walls: wood wainscot below, painted above
    const wallM = mat(room.wall, { roughness: 0.95 }), panelM = mat(room.panel, { roughness: 0.55 });
    const wall = (w, x, z, ry) => {
      const up = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wallM); up.position.set(x, H / 2, z); up.rotation.y = ry; up.receiveShadow = true; scene.add(up);
      const wd = new THREE.Mesh(new THREE.BoxGeometry(w, 1.05, 0.04), panelM); wd.position.set(x, 0.525, z); wd.rotation.y = ry;
      wd.translateZ(0.02); scene.add(wd);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.07), panelM); rail.position.set(x, 1.07, z); rail.rotation.y = ry; rail.translateZ(0.035); scene.add(rail);
      for (let i = -w / 2 + 0.6; i < w / 2; i += 0.9) {
        const g = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.85, 0.012), mat(new THREE.Color(room.panel).multiplyScalar(0.7)));
        g.position.set(x, 0.52, z); g.rotation.y = ry; g.translateX(i); g.translateZ(0.045); scene.add(g);
      }
    };
    wall(W, 0, backZ, 0); wall(D, -W / 2, backZ + D / 2, Math.PI / 2); wall(D, W / 2, backZ + D / 2, -Math.PI / 2); wall(W, 0, frontZ, Math.PI);
    // ceiling: faces down, away from the sky light, so it glows a little instead of going black
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat('#f3eee4', { emissive: '#8a8274', emissiveIntensity: 0.55 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, backZ + D / 2); scene.add(ceil);
    const cornice = mat('#e9e1d0', { roughness: 0.8 });
    for (const [w, x, z, ry] of [[W, 0, backZ + 0.05, 0], [W, 0, frontZ - 0.05, 0], [D, -W / 2 + 0.05, backZ + D / 2, Math.PI / 2], [D, W / 2 - 0.05, backZ + D / 2, Math.PI / 2]]) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.1), cornice); c.position.set(x, H - 0.06, z); c.rotation.y = ry; scene.add(c);
    }
    for (const x of [-2.4, 0, 2.4]) for (const z of [-1.4, 1.4]) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.5), new THREE.MeshBasicMaterial({ color: '#fff7e6' }));
      panel.rotation.x = Math.PI / 2; panel.position.set(x, H - 0.005, z); scene.add(panel);
    }

    // back wall: painting, board name plaque, clock
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.86, 1.2, 0.05), mat(room.accent, { metalness: 0.5, roughness: 0.35 }));
    frame.position.set(0, 2.35, backZ + 0.03); scene.add(frame);
    const art = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.06), new THREE.MeshStandardMaterial({ map: painting(room.painting), roughness: 0.9 }));
    art.position.set(0, 2.35, backZ + 0.06); scene.add(art);
    const name = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshStandardMaterial({ map: plaque([room.name.hi, room.name.en], { bg: '#2c1f16', fg: '#ecd29a' }), roughness: 0.5 }));
    name.position.set(-2.55, 2.45, backZ + 0.03); scene.add(name);
    this.clockHands = this.buildClock(2.55, 2.45, backZ + 0.03);
    const fl = flag(); fl.position.set(3.4, 0, backZ + 0.7); scene.add(fl); this.flag = fl;
    // window on the side wall: daylight glass with a wooden frame and glazing bars, soft pleated curtains
    const wx = -W / 2 + 0.02, wz = 0.8;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.4), new THREE.MeshBasicMaterial({ color: '#fdf3dc' }));
    win.position.set(wx, 2.1, wz); win.rotation.y = Math.PI / 2; scene.add(win);
    const wood = mat(room.panel, { roughness: 0.5 });
    const bar = (w, h, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, w), wood); b.position.set(wx + 0.02, y, z); scene.add(b); };
    bar(1.7, 0.07, 2.8, wz); bar(1.7, 0.07, 1.4, wz); bar(0.07, 1.4, 2.1, wz - 0.82); bar(0.07, 1.4, 2.1, wz + 0.82);
    bar(0.035, 1.4, 2.1, wz); bar(1.6, 0.035, 2.1, wz);
    const curtainM = new THREE.MeshStandardMaterial({ color: new THREE.Color(room.carpet).lerp(new THREE.Color('#e8dcc4'), 0.35), roughness: 1, side: THREE.DoubleSide });
    for (const dz of [-1.02, 1.02]) {
      const g = new THREE.PlaneGeometry(0.5, 2.35, 24, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 0.25) * 38) * 0.035); // pleats
      g.computeVertexNormals();
      const c = new THREE.Mesh(g, curtainM); c.rotation.y = Math.PI / 2; c.position.set(wx + 0.09, 1.92, wz + dz); scene.add(c);
    }
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.7, 10), mat(room.accent, { metalness: 0.6, roughness: 0.3 }));
    rod.rotation.x = Math.PI / 2; rod.position.set(wx + 0.12, 3.12, wz); scene.add(rod);

    // a potted plant: a fan of long leaves
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 20), mat('#8a5a3a', { roughness: 0.7 })); pot.position.set(-3.6, 0.2, backZ + 0.8); scene.add(pot);
    const soil = new THREE.Mesh(new THREE.CircleGeometry(0.19, 20), mat('#2e2119')); soil.rotation.x = -Math.PI / 2; soil.position.set(-3.6, 0.39, backZ + 0.8); scene.add(soil);
    const leafM = [mat('#3f6b3a', { roughness: 0.6 }), mat('#4d7d42', { roughness: 0.6 })];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, tilt = 0.35 + (i % 3) * 0.18;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), leafM[i % 2]);
      leaf.scale.set(0.32, 1.5, 0.12);
      leaf.position.set(-3.6 + Math.cos(a) * 0.12, 0.62 + (i % 2) * 0.1, backZ + 0.8 + Math.sin(a) * 0.12);
      leaf.rotation.set(Math.sin(a) * tilt, -a, -Math.cos(a) * tilt); scene.add(leaf);
    }

    // the wall behind the candidate (seen while they answer): a door, a bookcase, an honours board and a lamp
    const fz = frontZ - 0.02;
    const doorM = mat(new THREE.Color(room.panel).multiplyScalar(0.85), { roughness: 0.5 });
    const door = new THREE.Group(); door.position.set(-2.1, 0, fz); door.rotation.y = Math.PI; scene.add(door);
    const frameD = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.35, 0.06), wood); frameD.position.set(0, 1.175, 0.02); door.add(frameD);
    for (const dx of [-0.35, 0.35]) {
      const leafD = new THREE.Mesh(new THREE.BoxGeometry(0.66, 2.2, 0.05), doorM); leafD.position.set(dx, 1.12, 0.05); door.add(leafD);
      for (const py of [0.55, 1.55]) { const pnl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.7, 0.02), wood); pnl.position.set(dx, py, 0.085); door.add(pnl); }
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), mat('#c9a45c', { metalness: 0.8, roughness: 0.25 })); knob.position.set(dx > 0 ? 0.06 : -0.06, 1.05, 0.1); door.add(knob);
    }
    const shelf = new THREE.Group(); shelf.position.set(1.9, 0, fz - 0.06); shelf.rotation.y = Math.PI; scene.add(shelf); // clear of the dado rail
    const caseM = mat(room.panel, { roughness: 0.55 });
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.1, 0.04), mat(new THREE.Color(room.panel).multiplyScalar(0.6))); back.position.set(0, 1.05, 0.02); shelf.add(back);
    for (const sx of [-0.8, 0.8]) { const side = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.1, 0.34), caseM); side.position.set(sx, 1.05, 0.17); shelf.add(side); }
    const bookCols = ['#7a2e2e', '#2e4a6b', '#3d5a3a', '#8a6a2e', '#5a3a5a', '#2b2b2b', '#a8542f', '#e6dcc4'];
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 5; k++) {
      const y = 0.08 + k * 0.48;
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.03, 0.32), caseM); board.position.set(0, y, 0.17); shelf.add(board);
      if (k === 4) break;
      for (let x = -0.74; x < 0.72;) {
        const bw = 0.03 + rnd() * 0.035, bh = 0.26 + rnd() * 0.13;
        const book = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.22 + rnd() * 0.06), mat(bookCols[Math.floor(rnd() * bookCols.length)], { roughness: 0.8 }));
        book.position.set(x + bw / 2, y + 0.015 + bh / 2, 0.16); if (rnd() < 0.08) book.rotation.z = 0.18; shelf.add(book);
        x += bw + 0.004 + (rnd() < 0.1 ? 0.08 : 0);
      }
    }
    const honours = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.75), new THREE.MeshStandardMaterial({ map: plaque(['सत्यमेव जयते', 'Satyameva Jayate'], { w: 512, h: 340, bg: '#2c1f16', fg: '#ecd29a', size: 56 }), roughness: 0.5 }));
    honours.position.set(0, 2.45, fz - 0.01); honours.rotation.y = Math.PI; scene.add(honours);
    const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#fff1d6', emissive: '#ffd9a0', emissiveIntensity: 1.2 }));
    sconce.rotation.x = Math.PI; sconce.position.set(-0.2 + 0.95, 2.4, fz - 0.08); scene.add(sconce);
    const glow = new THREE.PointLight('#ffd9a0', 0.6, 4, 2); glow.position.set(0.75, 2.3, fz - 0.4); scene.add(glow);
  }

  buildClock(x, y, z) {
    const g = new THREE.Group(); g.position.set(x, y, z + 0.02);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.26, 32), mat('#fbf7ef')); g.add(face);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.02, 8, 32), mat(this.room.accent, { metalness: 0.6, roughness: 0.3 })); g.add(rim);
    for (let i = 0; i < 12; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.04, 0.005), mat('#222')); const a = (i / 12) * Math.PI * 2; t.position.set(Math.sin(a) * 0.21, Math.cos(a) * 0.21, 0.005); t.rotation.z = -a; g.add(t); }
    const hand = (len, w) => { const p = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.006), mat('#1a1a1a')); m.position.y = len / 2; p.add(m); p.position.z = 0.01; g.add(p); return p; };
    this.scene.add(g);
    return { h: hand(0.12, 0.016), m: hand(0.18, 0.01) };
  }

  buildBoard() {
    const { scene, room } = this;
    const n = room.members.length, gap = 1.12, L = n * gap + 0.6;
    // table with cloth top
    const top = new THREE.Mesh(new THREE.BoxGeometry(L, 0.06, 0.95), mat(room.panel, { roughness: 0.45 }));
    top.position.set(0, 0.76, TABLE_Z); top.castShadow = true; top.receiveShadow = true; scene.add(top);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(L - 0.04, 0.012, 0.9), mat(room.id === 'upsc' ? '#2f4a3a' : '#33405a', { roughness: 1 }));
    cloth.position.set(0, 0.796, TABLE_Z); cloth.receiveShadow = true; scene.add(cloth);
    const modesty = new THREE.Mesh(new THREE.BoxGeometry(L, 0.7, 0.04), mat(room.panel, { roughness: 0.5 }));
    modesty.position.set(0, 0.4, TABLE_Z + 0.46); modesty.castShadow = true; modesty.receiveShadow = true; scene.add(modesty);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(L, 0.03, 0.05), mat(room.accent, { metalness: 0.4, roughness: 0.4 }));
    trim.position.set(0, 0.7, TABLE_Z + 0.48); scene.add(trim);

    this.members = new Map();
    room.members.forEach((spec, i) => {
      const x = (i - (n - 1) / 2) * gap;
      const isChair = spec.id === 'chair';
      const c = chair(isChair, isChair ? '#5a1f1f' : '#3a2a22'); c.position.set(x, 0, SEAT_Z); scene.add(c);
      const p = new Person(spec, { facing: 1 }); p.root.position.set(x, 0, SEAT_Z + 0.08); scene.add(p.root);
      this.members.set(spec.id, p);
      // name plate
      const tex = plaque([spec.label.hi, spec.label.en], { w: 384, h: 128, bg: '#f4ead2', fg: '#3a2a1d', size: 40 });
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.02), [mat('#e8dcc0'), mat('#e8dcc0'), mat('#e8dcc0'), mat('#e8dcc0'), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), mat('#e8dcc0')]);
      plate.position.set(x, 0.86, TABLE_Z + 0.36); plate.rotation.x = -0.25; scene.add(plate);
      // glass of water, file, pen
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.11, 16), new THREE.MeshStandardMaterial({ color: '#cfe6f2', transparent: true, opacity: 0.45, roughness: 0.05 }));
      glass.position.set(x + 0.36, 0.86, TABLE_Z + 0.15); scene.add(glass);
      const file = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.24), mat(i % 2 ? '#c9b48a' : '#7d9bb5'));
      file.position.set(x - 0.05, 0.812, TABLE_Z + 0.05); file.rotation.y = 0.1 * (i - 1); file.castShadow = true; scene.add(file);
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.004, 0.29), mat('#fbfaf6'));
      paper.position.set(x + 0.14, 0.815, TABLE_Z + 0.08); paper.rotation.y = -0.15; scene.add(paper);
    });
    // a bell for the chair, a nameplate for the room
    const chairX = (room.members.findIndex((m) => m.id === 'chair') - (n - 1) / 2) * gap;
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#c9a45c', { metalness: 0.8, roughness: 0.25 }));
    bell.position.set(chairX - 0.38, 0.81, TABLE_Z + 0.2); scene.add(bell);
  }

  buildCandidate(c) {
    const ch = chair(false, '#3a2a22'); ch.rotation.y = Math.PI; ch.position.set(0, 0, CAND_Z); this.scene.add(ch);
    const spec = c.sex === 'f'
      ? { label: { en: 'You', hi: 'आप' }, sex: 'f', age: 'young', skin: '#bf8a62', hair: 'bun', outfit: 'blazer', color: '#26324a', accent: '#f1e7d6' }
      : { label: { en: 'You', hi: 'आप' }, sex: 'm', age: 'young', skin: '#b5815a', hair: 'short', outfit: 'suit', color: '#2b3140', accent: '#6c2b2b' };
    this.candidate = new Person(spec, { facing: -1, showLegs: true });
    this.candidate.root.position.set(0, 0, CAND_Z - 0.06); this.scene.add(this.candidate.root);
  }

  /* -------------------------------- control -------------------------------- */
  // phase: 'speaking' (member asking) | 'answering' | 'thinking' | 'idle'
  setState({ phase, speaker }) {
    this.answering = phase === 'answering';
    this.speakingId = phase === 'speaking' ? speaker : null;
    if (phase === 'speaking' && speaker) { this.shot = 'member'; this.focusId = speaker; }
    else if (phase === 'answering') this.shot = 'candidate';
    else if (phase === 'thinking') { this.shot = speaker ? 'member' : 'wide'; this.focusId = speaker || this.focusId; }
    else this.shot = 'wide';
  }
  setMicLevelGetter(fn) { this.micLevel = fn || (() => 0); }
  setShot(s) { this.shot = s; }

  targetShot() {
    const cand = this.candidate.headWorld(new THREE.Vector3());
    const focus = this.members.get(this.focusId) || this.members.get('chair');
    const fh = focus.headWorld(new THREE.Vector3());
    const pos = new THREE.Vector3(), look = new THREE.Vector3();
    let fov = 36;
    if (this.shot === 'member') {
      // medium close-up of the member asking, from the candidate's side of the table at eye level,
      // a little off-axis (a three-quarter view), head in the upper third of the frame
      const toCand = cand.clone().sub(fh).setY(0).normalize();
      const right = new THREE.Vector3().crossVectors(UP, toCand).normalize();
      const side = fh.x > 0.05 ? 1 : fh.x < -0.05 ? -1 : 0.6;
      pos.copy(fh).addScaledVector(toCand, 2.35).addScaledVector(right, side * 0.5);
      pos.y = fh.y + 0.06;
      look.copy(fh).add(new THREE.Vector3(0, -0.17, 0));
      fov = 32;
    } else if (this.shot === 'candidate') {
      // matching reverse shot of the candidate from the board's side: head to lap, eye level
      const fromBoard = cand.clone().sub(fh).setY(0).normalize();
      const right = new THREE.Vector3().crossVectors(UP, fromBoard).normalize();
      const side = fh.x > 0.05 ? 1 : fh.x < -0.05 ? -1 : -0.6;
      pos.copy(cand).addScaledVector(fromBoard, -1.9).addScaledVector(right, side * 0.35);
      pos.y = cand.y + 0.04;
      look.copy(cand).add(new THREE.Vector3(0, -0.3, 0));
      fov = 34;
    } else {
      // the whole board, from behind and to the side of the candidate so nobody is hidden
      pos.set(1.25, 2.3, 4.9); look.set(0.1, 0.95, -1.5); fov = 40;
    }
    return { pos, look, fov };
  }

  resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.portrait = h > w;
    this.camera.updateProjectionMatrix();
  }

  frame() {
    const dt = Math.min(0.05, this.clock.getDelta()), t = this.clock.elapsedTime;
    // camera director
    const { pos, look, fov } = this.targetShot();
    if (this.portrait && this.shot !== 'wide') look.y -= 0.32; // lift faces above the subtitle/answer panel on phones
    const fovAdj = this.portrait ? fov * 1.35 : fov; // keep faces in frame on tall phone screens
    const k = this.reduced ? 1 : 1 - Math.exp(-dt * 2.4);
    this.camPos.lerp(pos, k); this.camLook.lerp(look, k); this.camFov += (fovAdj - this.camFov) * k;
    const drift = this.reduced ? 0 : 1;
    this.camera.position.copy(this.camPos).add(new THREE.Vector3(Math.sin(t * 0.31) * 0.02 * drift, Math.sin(t * 0.47) * 0.012 * drift, 0));
    this.camera.fov = this.camFov; this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.camLook);

    // people
    const candHead = this.candidate.headWorld(new THREE.Vector3());
    const speaker = this.speakingId ? this.members.get(this.speakingId) : null;
    const speakerHead = speaker ? speaker.headWorld(new THREE.Vector3()) : null;
    for (const [id, p] of this.members) {
      const talking = id === this.speakingId;
      const talk = talking ? 0.25 + 0.75 * Math.abs(Math.sin(t * 10.5 + Math.sin(t * 2.7) * 2.2)) * (0.6 + 0.4 * Math.sin(t * 1.3)) : 0;
      const lookAt = talking || this.answering || !speakerHead ? candHead : (id.charCodeAt(1) + Math.floor(t / 4)) % 3 === 0 ? candHead : speakerHead;
      p.update(dt, t, { talk, lookAt, writing: this.answering && (id.charCodeAt(1) + Math.floor(t / 5)) % 2 === 0 });
    }
    const lvl = this.answering ? Math.min(1, this.micLevel() * 3.2) : 0;
    const lookTarget = speakerHead || (this.members.get(this.focusId) || this.members.get('chair')).headWorld(new THREE.Vector3());
    this.candidate.update(dt, t, { talk: lvl, lookAt: lookTarget });

    // clock + flag
    const now = new Date();
    this.clockHands.m.rotation.z = -((now.getMinutes() + now.getSeconds() / 60) / 60) * Math.PI * 2;
    this.clockHands.h.rotation.z = -(((now.getHours() % 12) + now.getMinutes() / 60) / 12) * Math.PI * 2;
    const cloth = this.flag.userData.cloth, posAttr = cloth.geometry.attributes.position;
    if (!cloth.userData.base) cloth.userData.base = Float32Array.from(posAttr.array);
    const base = cloth.userData.base;
    for (let i = 0; i < posAttr.count; i++) {
      const x = base[i * 3] + 0.3;
      posAttr.array[i * 3 + 2] = Math.sin(x * 7 + t * 2.2) * 0.025 * x;
    }
    posAttr.needsUpdate = true;

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.running = false; cancelAnimationFrame(this.raf);
    this.ro.disconnect(); document.removeEventListener('visibilitychange', this.onVis);
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      ms.forEach((m) => { m.map?.dispose(); m.dispose(); });
    });
    this.envTex?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
