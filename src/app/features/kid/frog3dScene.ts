'use client';

import * as THREE from 'three';
import type { TaleState } from './wakeCalls';

export type Frog3DController = {
  setState(state: TaleState): void;
  triggerActivation(): void;
  setPointer(x: number, y: number): void;
  setAudioLevel(level: number): void;
  setMoving(moving: boolean): void;
  setReducedMotion(reduced: boolean): void;
  setSize(width: number, height: number): void;
  dispose(): void;
};

type MountOptions = {
  reducedMotion: boolean;
  getAudioLevel?: () => number;
  getMoveVelocity?: () => { vx: number; vy: number };
};

type StatePalette = {
  accent: number;
  ring: number;
  sparkle: number;
  pointIntensity: number;
};

const STATE_PALETTES: Record<TaleState, StatePalette> = {
  ready: { accent: 0x2fa866, ring: 0x5be397, sparkle: 0x8ef5b8, pointIntensity: 0.42 },
  hearing: { accent: 0xffb703, ring: 0xffd166, sparkle: 0xffe89e, pointIntensity: 1.05 },
  thinking: { accent: 0x38b2f5, ring: 0x7cd1ff, sparkle: 0xbde8ff, pointIntensity: 0.88 },
  talking: { accent: 0xee86ab, ring: 0xffa6c6, sparkle: 0xffd8e6, pointIntensity: 0.98 },
  starting: { accent: 0x38b2f5, ring: 0x80d4ff, sparkle: 0xc2ebff, pointIntensity: 0.5 },
  resting: { accent: 0x6b8779, ring: 0x8fa89b, sparkle: 0xa3bdb0, pointIntensity: 0.14 },
  off: { accent: 0x6b8779, ring: 0x8fa89b, sparkle: 0xa3bdb0, pointIntensity: 0.1 },
  trouble: { accent: 0xe5594f, ring: 0xff8a80, sparkle: 0xffb4ab, pointIntensity: 0.72 },
};

const LID_OPEN = -Math.PI * 0.54;
const LID_CLOSED = Math.PI * 0.48;
const BURST_DURATION = 0.72;

const damp = (cur: number, target: number, lambda: number, dt: number) =>
  cur + (target - cur) * (1 - Math.exp(-lambda * dt));

function createContactShadowTexture(): THREE.CanvasTexture | null {
  const doc = document.createElement('canvas');
  doc.width = 128;
  doc.height = 128;
  const ctx = doc.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(18, 46, 30, 0.45)');
  grad.addColorStop(0.6, 'rgba(18, 46, 30, 0.18)');
  grad.addColorStop(1, 'rgba(18, 46, 30, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(doc);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Tạo sân khấu 3D nhân vật ếch Taletale trên lá sen bằng Three.js.
 * Trả về `null` nếu không khởi tạo được WebGL.
 */
export function mountFrog3D(
  canvas: HTMLCanvasElement,
  initialState: TaleState,
  opts: MountOptions,
): Frog3DController | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    });
  } catch {
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
  camera.position.set(0, 0.44, 5.15);
  camera.lookAt(0, 0.04, 0);

  // Ánh sáng 3 điểm giúp nhân vật mềm mại, nổi bật ở cả theme sáng và tối
  const hemiLight = new THREE.HemisphereLight(0xf6fff8, 0x26543d, 1.38);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.48);
  keyLight.position.set(2.4, 3.6, 3.4);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xc2f0ff, 0.88);
  rimLight.position.set(-2.8, 1.6, -1.8);
  scene.add(rimLight);

  const stateLight = new THREE.PointLight(
    STATE_PALETTES[initialState].accent,
    STATE_PALETTES[initialState].pointIntensity,
    4.6,
  );
  stateLight.position.set(0, -0.22, 1.55);
  scene.add(stateLight);

  // Bảng vật liệu dùng chung
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x7cc455, roughness: 0.42, metalness: 0.04 });
  const greenDarkMat = new THREE.MeshStandardMaterial({ color: 0x4b7b37, roughness: 0.56, metalness: 0.04 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xe6df9d, roughness: 0.52, metalness: 0.02 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f2, roughness: 0.18, metalness: 0.04 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.14, metalness: 0.08 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lashMat = new THREE.MeshStandardMaterial({ color: 0x263222, roughness: 0.45 });
  const mouthInsideMat = new THREE.MeshStandardMaterial({ color: 0x3b262a, roughness: 0.65 });
  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xe87385, roughness: 0.35, metalness: 0.02 });
  const blushMat = new THREE.MeshStandardMaterial({
    color: 0xf497ad,
    roughness: 0.6,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x349159, roughness: 0.5, metalness: 0.03 });
  const padRimMat = new THREE.MeshStandardMaterial({ color: 0x20663d, roughness: 0.62 });
  const lotusOuterMat = new THREE.MeshStandardMaterial({ color: 0xf08aa8, roughness: 0.45 });
  const lotusMidMat = new THREE.MeshStandardMaterial({ color: 0xf6a9c4, roughness: 0.4 });
  const lotusTipMat = new THREE.MeshStandardMaterial({ color: 0xffd5e4, roughness: 0.36 });

  // Lá sen + búp sen nhỏ
  const padGroup = new THREE.Group();
  padGroup.position.set(0, -0.66, 0);
  scene.add(padGroup);

  const padGeo = new THREE.CylinderGeometry(0.95, 0.99, 0.085, 36, 1, false, 0.24, Math.PI * 2 - 0.48);
  const padMesh = new THREE.Mesh(padGeo, padMat);
  padMesh.rotation.y = -Math.PI * 0.68;
  padGroup.add(padMesh);

  const padVeinGeo = new THREE.TorusGeometry(0.89, 0.018, 8, 36, Math.PI * 2 - 0.54);
  const padVein = new THREE.Mesh(padVeinGeo, padRimMat);
  padVein.rotation.x = Math.PI / 2;
  padVein.rotation.z = Math.PI * 0.68 + 0.27;
  padVein.position.y = 0.044;
  padGroup.add(padVein);

  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    color: shadowTex ? 0xffffff : 0x163826,
    map: shadowTex ?? undefined,
    transparent: true,
    opacity: shadowTex ? 0.95 : 0.28,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.32), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0, 0.046, 0.06);
  padGroup.add(shadowDisc);

  // Búp sen bên trái-sau lá (không bị huy hiệu góc phải dưới che khuất)
  const lotusGroup = new THREE.Group();
  lotusGroup.position.set(-0.68, 0.11, -0.22);
  lotusGroup.rotation.z = 0.18;
  padGroup.add(lotusGroup);

  const petalGeo = new THREE.SphereGeometry(0.11, 14, 12);
  const petalConfigs = [
    { x: -0.075, y: 0.02, z: 0.03, rz: 0.52, rx: 0.18, sy: 1.35, mat: lotusOuterMat },
    { x: 0.075, y: 0.02, z: 0.03, rz: -0.52, rx: 0.18, sy: 1.35, mat: lotusOuterMat },
    { x: 0, y: 0.03, z: -0.06, rz: 0, rx: -0.35, sy: 1.4, mat: lotusMidMat },
    { x: 0, y: 0.07, z: 0.02, rz: 0, rx: 0.05, sy: 1.55, mat: lotusTipMat },
  ];
  for (const cfg of petalConfigs) {
    const p = new THREE.Mesh(petalGeo, cfg.mat);
    p.position.set(cfg.x, cfg.y, cfg.z);
    p.rotation.set(cfg.rx, 0, cfg.rz);
    p.scale.set(0.75, cfg.sy, 0.48);
    lotusGroup.add(p);
  }

  // Nhóm nhân vật ếch (đặt tâm tại mặt lá sen để squash & stretch tự nhiên)
  const frogRoot = new THREE.Group();
  frogRoot.position.set(0, -0.60, 0);
  scene.add(frogRoot);

  const headTilt = new THREE.Group();
  frogRoot.add(headTilt);

  // Thân / đầu ếch mũm mĩm
  const bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.82, 32, 24), greenMat);
  bodyMesh.scale.set(1.12, 0.86, 0.94);
  bodyMesh.position.set(0, 0.62, 0);
  headTilt.add(bodyMesh);

  // Bụng kem ấm
  const bellyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.74, 32, 24), bellyMat);
  bellyMesh.scale.set(1.02, 0.74, 0.84);
  bellyMesh.position.set(0, 0.48, 0.16);
  headTilt.add(bellyMesh);

  // Bầu cổ phồng nhẹ khi đang nói
  const vocalSac = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 14), bellyMat);
  vocalSac.position.set(0, 0.25, 0.56);
  vocalSac.scale.set(1.12, 0.72, 0.78);
  headTilt.add(vocalSac);

  // Hai bàn tay nhỏ có 3 ngón tròn
  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.74, 0.36, 0.26);
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.30, 8, 12), greenMat);
    limb.position.set(side * 0.04, -0.17, 0.12);
    limb.rotation.set(-0.55, 0, side * 0.32);
    arm.add(limb);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), greenMat);
    palm.scale.set(1.15, 0.68, 1.08);
    palm.position.set(side * 0.09, -0.29, 0.24);
    arm.add(palm);

    const toeGeo = new THREE.SphereGeometry(0.048, 10, 8);
    for (const [tx, tz] of [[-0.08, 0.08], [0, 0.11], [0.08, 0.08]]) {
      const toe = new THREE.Mesh(toeGeo, greenMat);
      toe.position.set(side * 0.09 + tx, -0.30, 0.24 + tz);
      arm.add(toe);
    }
    return arm;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  headTilt.add(leftArm, rightArm);

  // Hai chân sau xanh đậm ngồi gọn hai bên
  const legGeo = new THREE.SphereGeometry(0.32, 18, 14);
  for (const side of [-1, 1] as const) {
    const thigh = new THREE.Mesh(legGeo, greenDarkMat);
    thigh.scale.set(0.76, 0.92, 0.88);
    thigh.position.set(side * 0.72, 0.28, -0.16);
    thigh.rotation.z = side * 0.26;
    headTilt.add(thigh);
  }

  // Hai mắt lồi 3D với đồng tử xoay theo hướng nhìn + mí mắt chớp mượt
  type EyeRig = { pupilPivot: THREE.Group; lid: THREE.Mesh; sleepArc: THREE.Mesh };
  const eyes: EyeRig[] = [];
  for (const side of [-1, 1] as const) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.45, 1.19, 0.23);
    headTilt.add(eyeGroup);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 18), greenMat);
    eyeGroup.add(dome);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.232, 24, 18), scleraMat);
    sclera.position.set(0, 0, 0.11);
    eyeGroup.add(sclera);

    const pupilPivot = new THREE.Group();
    pupilPivot.position.set(0, 0, 0.11);
    eyeGroup.add(pupilPivot);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.142, 20, 14), pupilMat);
    pupil.scale.set(1, 1, 0.34);
    pupil.position.set(0, 0, 0.194);
    pupilPivot.add(pupil);

    const catchBig = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), catchlightMat);
    catchBig.scale.set(1, 1, 0.38);
    catchBig.position.set(-0.048, 0.056, 0.234);
    pupilPivot.add(catchBig);

    const catchSmall = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), catchlightMat);
    catchSmall.scale.set(1, 1, 0.38);
    catchSmall.position.set(0.052, -0.042, 0.232);
    pupilPivot.add(catchSmall);

    // Bán cầu mí mắt lớn hơn hẳn tròng mắt + đồng tử + đốm sáng (r = 0.272 > 0.251)
    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(0.272, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      greenMat,
    );
    lid.position.set(0, 0, 0.11);
    lid.rotation.x = LID_OPEN;
    eyeGroup.add(lid);

    // Đường mi cong khi nhắm mắt ngủ (nằm ngay ngoài mí đã đóng)
    const sleepArc = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.021, 8, 20, Math.PI * 0.85), lashMat);
    sleepArc.position.set(0, -0.015, 0.39);
    sleepArc.rotation.z = Math.PI + Math.PI * 0.075;
    sleepArc.visible = false;
    eyeGroup.add(sleepArc);

    eyes.push({ pupilPivot, lid, sleepArc });
  }

  // Hai lỗ mũi sát mặt cầu đầu
  const nostrilGeo = new THREE.SphereGeometry(0.036, 12, 10);
  for (const side of [-1, 1] as const) {
    const nostril = new THREE.Mesh(nostrilGeo, greenDarkMat);
    nostril.scale.set(1.1, 0.88, 0.6);
    nostril.position.set(side * 0.095, 0.94, 0.685);
    nostril.rotation.x = -0.42;
    headTilt.add(nostril);
  }

  // Má ửng hồng
  const cheekGeo = new THREE.SphereGeometry(0.135, 16, 12);
  const cheeks: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const cheek = new THREE.Mesh(cheekGeo, blushMat);
    cheek.scale.set(1.22, 0.68, 0.34);
    cheek.position.set(side * 0.53, 0.66, 0.635);
    cheek.rotation.y = side * 0.58;
    cheek.rotation.x = -0.1;
    headTilt.add(cheek);
    cheeks.push(cheek);
  }

  // Hệ thống miệng 3D: cười mỉm cong ôm sát mặt bụng, há miệng nói/nghe kèm lưỡi hồng, miệng chữ O suy nghĩ
  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.64, 0.72),
    new THREE.Vector3(-0.11, 0.55, 0.785),
    new THREE.Vector3(0, 0.525, 0.802),
    new THREE.Vector3(0.11, 0.55, 0.785),
    new THREE.Vector3(0.22, 0.64, 0.72),
  ]);
  const smileMouth = new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 24, 0.03, 10, false), lashMat);
  headTilt.add(smileMouth);

  const sleepSmileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.12, 0.61, 0.768),
    new THREE.Vector3(0, 0.57, 0.798),
    new THREE.Vector3(0.12, 0.61, 0.768),
  ]);
  const sleepSmileMouth = new THREE.Mesh(new THREE.TubeGeometry(sleepSmileCurve, 18, 0.024, 8, false), lashMat);
  sleepSmileMouth.visible = false;
  headTilt.add(sleepSmileMouth);

  const openMouthGroup = new THREE.Group();
  openMouthGroup.position.set(0, 0.58, 0.765);
  openMouthGroup.visible = false;
  headTilt.add(openMouthGroup);

  const mouthCavity = new THREE.Mesh(new THREE.SphereGeometry(0.20, 20, 14), mouthInsideMat);
  mouthCavity.scale.set(1.12, 0.78, 0.38);
  openMouthGroup.add(mouthCavity);

  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), tongueMat);
  tongue.scale.set(1.1, 0.56, 0.45);
  tongue.position.set(0, -0.075, 0.055);
  openMouthGroup.add(tongue);

  const thinkMouth = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 12), mouthInsideMat);
  thinkMouth.scale.set(0.95, 1.08, 0.45);
  thinkMouth.position.set(0, 0.57, 0.778);
  thinkMouth.visible = false;
  headTilt.add(thinkMouth);

  // Hiệu ứng 3D khi kích hoạt: vòng hào quang quanh lá sen + vòng quỹ đạo phía sau/quanh thân + 6 hạt sao 3D
  const ringMat1 = new THREE.MeshBasicMaterial({
    color: STATE_PALETTES[initialState].ring,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const ringMat2 = new THREE.MeshBasicMaterial({
    color: STATE_PALETTES[initialState].ring,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const energyRing1 = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.028, 12, 56), ringMat1);
  energyRing1.position.set(0, -0.50, 0);
  energyRing1.rotation.set(Math.PI / 2, 0, 0);
  scene.add(energyRing1);

  const energyRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.022, 12, 56), ringMat2);
  energyRing2.position.set(0, -0.56, 0);
  energyRing2.rotation.set(Math.PI / 2, 0, 0);
  scene.add(energyRing2);

  const shockMats = [
    new THREE.MeshBasicMaterial({ color: STATE_PALETTES[initialState].ring, transparent: true, opacity: 0, depthWrite: false }),
    new THREE.MeshBasicMaterial({ color: STATE_PALETTES[initialState].sparkle, transparent: true, opacity: 0, depthWrite: false }),
  ];
  const shockRings = shockMats.map((mat) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.036, 10, 48), mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(0, -0.56, 0);
    scene.add(mesh);
    return mesh;
  });

  const sparkleGeo = new THREE.OctahedronGeometry(0.068, 0);
  const sparkleMat = new THREE.MeshStandardMaterial({
    color: STATE_PALETTES[initialState].sparkle,
    emissive: STATE_PALETTES[initialState].sparkle,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    transparent: true,
    opacity: 0,
  });
  const sparkles: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(sparkleGeo, sparkleMat);
    scene.add(s);
    sparkles.push(s);
  }

  // Trạng thái chuyển động
  let currentState: TaleState = initialState;
  let reducedMotion = opts.reducedMotion;
  let pointerX = 0;
  let pointerY = 0;
  let externalAudio = 0;
  let smoothAudio = 0;
  let isMoving = false;
  let dropBounceTimer = 0;
  let burstTimer = 0;
  let troubleTimer = 0;
  let blinkCooldown = 2.4;
  let blinkPhase = 0;
  let elapsed = 0;
  let rafId = 0;
  let lastNow = performance.now();
  let disposed = false;

  const targetAccentColor = new THREE.Color(STATE_PALETTES[initialState].accent);
  const targetRingColor = new THREE.Color(STATE_PALETTES[initialState].ring);
  const targetSparkleColor = new THREE.Color(STATE_PALETTES[initialState].sparkle);

  function applyMouth(state: TaleState, talkOpen: number, burstAmt: number) {
    const asleep = state === 'resting' || state === 'off';
    const isThinking = state === 'thinking' || state === 'trouble';
    const showOpen = state === 'talking' || state === 'hearing' || burstAmt > 0.28;

    smileMouth.visible = !asleep && !isThinking && !showOpen;
    sleepSmileMouth.visible = asleep && !showOpen;

    thinkMouth.visible = isThinking && !showOpen;

    openMouthGroup.visible = showOpen;
    if (showOpen) {
      const openScale = state === 'talking'
        ? 0.55 + talkOpen * 0.68
        : state === 'hearing'
          ? 0.74 + smoothAudio * 0.26
          : 0.65 + burstAmt * 0.35;
      openMouthGroup.scale.set(1 + burstAmt * 0.08, openScale, 1);
    }
  }

  function applyStaticPose(state: TaleState) {
    const pal = STATE_PALETTES[state];
    const asleep = state === 'resting' || state === 'off';
    const active = state === 'hearing' || state === 'talking' || state === 'thinking';

    stateLight.color.setHex(pal.accent);
    stateLight.intensity = pal.pointIntensity;
    ringMat1.color.setHex(pal.ring);
    ringMat2.color.setHex(pal.ring);
    sparkleMat.color.setHex(pal.sparkle);
    sparkleMat.emissive.setHex(pal.sparkle);

    frogRoot.position.y = -0.60;
    frogRoot.scale.set(1, 1, 1);
    headTilt.rotation.set(asleep ? 0.16 : 0, 0, state === 'thinking' ? 0.16 : state === 'trouble' ? -0.14 : 0);
    vocalSac.scale.set(1.12, 0.72, 0.78);
    rightArm.rotation.set(0, 0, state === 'talking' ? 2.15 : 0);
    blushMat.opacity = state === 'hearing' || state === 'talking' ? 0.72 : 0.22;

    for (const eye of eyes) {
      eye.lid.rotation.x = asleep ? LID_CLOSED : LID_OPEN;
      eye.sleepArc.visible = asleep;
      eye.pupilPivot.rotation.set(state === 'thinking' ? -0.22 : 0, state === 'thinking' ? 0.22 : 0, 0);
    }

    applyMouth(state, 0.55, 0);

    ringMat1.opacity = active ? 0.52 : 0;
    ringMat2.opacity = active ? 0.32 : 0;
    shockMats.forEach((m) => { m.opacity = 0; });
    sparkleMat.opacity = active ? 0.75 : 0;
    sparkles.forEach((s, i) => {
      const a = (i / sparkles.length) * Math.PI * 2 + 0.3;
      s.position.set(Math.cos(a) * 1.12, 0.28 + Math.sin(a * 2) * 0.28, Math.sin(a) * 0.72);
      s.scale.setScalar(0.85);
    });
    renderer.render(scene, camera);
  }

  function step(dt: number) {
    elapsed += dt;
    const rawLevel = opts.getAudioLevel ? opts.getAudioLevel() : externalAudio;
    smoothAudio = damp(smoothAudio, Math.min(1, Math.max(0, rawLevel)), 12, dt);

    if (burstTimer > 0) burstTimer = Math.max(0, burstTimer - dt);
    if (troubleTimer > 0) troubleTimer = Math.max(0, troubleTimer - dt);
    if (dropBounceTimer > 0) dropBounceTimer = Math.max(0, dropBounceTimer - dt);
    const burstProgress = burstTimer > 0 ? 1 - burstTimer / BURST_DURATION : 0;
    const burstAmt = burstTimer > 0 ? Math.sin(burstProgress * Math.PI) : 0;
    const moveVel = opts.getMoveVelocity ? opts.getMoveVelocity() : { vx: 0, vy: 0 };
    const dropProgress = dropBounceTimer > 0 ? 1 - dropBounceTimer / 0.42 : 0;
    const dropSquash = dropBounceTimer > 0 ? Math.sin(dropProgress * Math.PI * 2) * 0.14 * (1 - dropProgress) : 0;

    const pal = STATE_PALETTES[currentState];
    targetAccentColor.setHex(pal.accent);
    targetRingColor.setHex(pal.ring);
    targetSparkleColor.setHex(pal.sparkle);

    stateLight.color.lerp(targetAccentColor, 1 - Math.exp(-6 * dt));
    stateLight.intensity = damp(stateLight.intensity, pal.pointIntensity + burstAmt * 0.75 + (currentState === 'hearing' ? smoothAudio * 0.55 : 0), 8, dt);
    ringMat1.color.lerp(targetRingColor, 1 - Math.exp(-6 * dt));
    ringMat2.color.lerp(targetRingColor, 1 - Math.exp(-6 * dt));
    sparkleMat.color.lerp(targetSparkleColor, 1 - Math.exp(-6 * dt));
    sparkleMat.emissive.copy(sparkleMat.color);

    const asleep = currentState === 'resting' || currentState === 'off';
    const hearing = currentState === 'hearing';
    const thinking = currentState === 'thinking';
    const talking = currentState === 'talking';
    const trouble = currentState === 'trouble';

    // Nhịp thở & độ nhún (+ nhấc nhẹ khi đang được di chuyển)
    const breathSpeed = asleep ? 1.35 : hearing ? 3.2 : talking ? 5.6 : 2.15;
    const breath = Math.sin(elapsed * breathSpeed);
    const hopOffset = burstAmt * 0.24;
    const talkBounce = talking ? Math.abs(Math.sin(elapsed * 6.8)) * 0.085 : 0;
    const thinkFloat = thinking ? Math.sin(elapsed * 2.8) * 0.055 + 0.05 : 0;
    const carryLift = isMoving ? 0.14 + Math.sin(elapsed * 7.5) * 0.045 : 0;
    frogRoot.position.y = damp(frogRoot.position.y, -0.60 + hopOffset + talkBounce + thinkFloat + carryLift, 14, dt);

    const squashBase = asleep ? breath * 0.036 : breath * 0.024;
    const burstSquash = burstTimer > 0 ? Math.sin(burstProgress * Math.PI * 2) * 0.12 * (1 - burstProgress) : 0;
    const hearingPump = hearing ? smoothAudio * 0.065 : 0;
    const sy = 1 + squashBase + burstSquash + dropSquash + hearingPump + (isMoving ? 0.04 : 0);
    const sx = 1 / Math.sqrt(Math.max(0.75, sy));
    frogRoot.scale.set(
      damp(frogRoot.scale.x, sx, 14, dt),
      damp(frogRoot.scale.y, sy, 14, dt),
      damp(frogRoot.scale.z, sx, 14, dt),
    );

    // Nghiêng đầu & lắc nhẹ khi lỗi hoặc nghiêng theo hướng di chuyển
    const shakeX = trouble && troubleTimer > 0 ? Math.sin(elapsed * 32) * 0.14 * (troubleTimer / 0.55) : 0;
    const velLeanZ = isMoving ? Math.max(-0.28, Math.min(0.28, -moveVel.vx * 0.34)) : 0;
    const velLeanX = isMoving ? Math.max(-0.2, Math.min(0.2, moveVel.vy * 0.24)) : 0;
    const velYaw = isMoving ? Math.max(-0.26, Math.min(0.26, moveVel.vx * 0.28)) : 0;
    const targetRotX = asleep ? 0.18 : hearing ? -0.10 : talking ? Math.sin(elapsed * 4.5) * 0.05 : -pointerY * 0.08 + velLeanX;
    const targetRotY = asleep ? 0 : pointerX * 0.22 + shakeX + velYaw + (thinking ? Math.sin(elapsed * 1.4) * 0.08 : 0);
    const targetRotZ = isMoving ? velLeanZ : thinking ? 0.17 : trouble ? -0.14 : hearing ? 0.07 : talking ? Math.sin(elapsed * 3.8) * 0.07 : 0;
    headTilt.rotation.x = damp(headTilt.rotation.x, targetRotX, 10, dt);
    headTilt.rotation.y = damp(headTilt.rotation.y, targetRotY, 10, dt);
    headTilt.rotation.z = damp(headTilt.rotation.z, targetRotZ, 9, dt);

    // Phồng bầu cổ khi nói
    const talkWave = talking ? 0.5 + 0.5 * Math.sin(elapsed * 9.5) * (0.65 + 0.35 * Math.sin(elapsed * 3.1)) : 0;
    vocalSac.scale.set(
      damp(vocalSac.scale.x, 1.12 + talkWave * 0.22, 14, dt),
      damp(vocalSac.scale.y, 0.72 + talkWave * 0.20, 14, dt),
      damp(vocalSac.scale.z, 0.78 + talkWave * 0.28, 14, dt),
    );

    // Vẫy tay phải khi nói hoặc khi vừa kích hoạt
    const waveTarget = burstTimer > 0
      ? 2.15 + Math.sin(elapsed * 18) * 0.34
      : talking
        ? 2.0 + Math.sin(elapsed * 9.5) * 0.28
        : hearing
          ? 0.25 + smoothAudio * 0.25
          : 0;
    rightArm.rotation.z = damp(rightArm.rotation.z, waveTarget, 12, dt);

    // Má ửng hồng
    const targetBlush = hearing || talking || burstTimer > 0 || isMoving ? 0.72 : asleep ? 0.12 : 0.26;
    blushMat.opacity = damp(blushMat.opacity, targetBlush, 8, dt);

    // Chớp mắt tự nhiên & hướng nhìn đồng tử
    if (!asleep) {
      blinkCooldown -= dt;
      if (blinkCooldown <= 0) {
        blinkPhase = 0.22;
        blinkCooldown = 2.8 + Math.random() * 2.2;
      }
      if (blinkPhase > 0) blinkPhase = Math.max(0, blinkPhase - dt);
    } else {
      blinkPhase = 0;
    }
    const blinkAmt = blinkPhase > 0 ? Math.sin((blinkPhase / 0.22) * Math.PI) : 0;
    const lidTarget = asleep ? LID_CLOSED : LID_OPEN + blinkAmt * (LID_CLOSED - LID_OPEN);

    const lookTargetY = thinking ? 0.24 : pointerX * 0.26;
    const lookTargetX = thinking ? -0.22 : -pointerY * 0.18;
    for (const eye of eyes) {
      eye.lid.rotation.x = damp(eye.lid.rotation.x, lidTarget, asleep ? 10 : 28, dt);
      eye.sleepArc.visible = asleep && eye.lid.rotation.x > 0.35;
      eye.pupilPivot.rotation.y = damp(eye.pupilPivot.rotation.y, lookTargetY, 12, dt);
      eye.pupilPivot.rotation.x = damp(eye.pupilPivot.rotation.x, lookTargetX, 12, dt);
    }

    // Miệng biểu cảm
    applyMouth(currentState, talkWave, burstAmt);

    // Vòng năng lượng 3D xoay quanh ếch
    const ringActive = hearing || talking || thinking;
    const energyLevel = hearing ? Math.max(0.28, smoothAudio) : talking ? 0.52 + talkWave * 0.35 : thinking ? 0.45 : 0;
    const targetRingOpacity1 = ringActive ? 0.35 + energyLevel * 0.48 : burstAmt * 0.65;
    const targetRingOpacity2 = ringActive ? 0.22 + energyLevel * 0.36 : burstAmt * 0.45;
    ringMat1.opacity = damp(ringMat1.opacity, targetRingOpacity1, 8, dt);
    ringMat2.opacity = damp(ringMat2.opacity, targetRingOpacity2, 8, dt);

    const spinSpeed = hearing ? 1.6 + smoothAudio * 2.2 : thinking ? 1.45 : talking ? 1.7 : 0.6;
    energyRing1.rotation.z += dt * spinSpeed;
    const ringScale1 = 0.96 + (hearing ? smoothAudio * 0.14 : Math.sin(elapsed * 3.0) * 0.05) + burstAmt * 0.14;
    energyRing1.scale.setScalar(damp(energyRing1.scale.x, ringScale1, 10, dt));

    energyRing2.rotation.z -= dt * spinSpeed * 0.6;
    const ringScale2 = 0.98 + (talking ? talkWave * 0.10 : hearing ? smoothAudio * 0.18 : Math.cos(elapsed * 2.4) * 0.05) + burstAmt * 0.18;
    energyRing2.scale.setScalar(damp(energyRing2.scale.x, ringScale2, 10, dt));

    // Sóng xung kích lan ra khi kích hoạt
    shockRings.forEach((mesh, idx) => {
      const mat = shockMats[idx];
      if (burstTimer <= 0) {
        mat.opacity = 0;
        return;
      }
      const delayed = Math.max(0, Math.min(1, (burstProgress - idx * 0.18) / 0.82));
      const eased = 1 - (1 - delayed) ** 2;
      mesh.scale.setScalar(0.85 + eased * 1.05);
      mesh.position.y = -0.56 + eased * 0.35;
      mat.opacity = delayed > 0 && delayed < 1 ? (1 - delayed) * 0.78 : 0;
    });

    // 6 hạt sao 3D quanh nhân vật
    const targetSparkleOpacity = ringActive ? 0.85 : burstTimer > 0 ? Math.sin(burstProgress * Math.PI) * 0.95 : 0;
    sparkleMat.opacity = damp(sparkleMat.opacity, targetSparkleOpacity, 9, dt);
    sparkles.forEach((s, i) => {
      const baseAngle = (i / sparkles.length) * Math.PI * 2;
      const angle = baseAngle + elapsed * (thinking ? 1.85 : talking ? 1.35 : 0.95);
      const radius = burstTimer > 0
        ? 1.12 + burstProgress * 0.36
        : thinking
          ? 1.24
          : hearing
            ? 1.18 + smoothAudio * 0.20
            : 1.20;
      const height = thinking
        ? 0.42 + Math.sin(elapsed * 3.1 + i * 1.2) * 0.28
        : talking
          ? ((elapsed * 0.85 + i * 0.18) % 1) * 1.25 - 0.16
          : hearing
            ? 0.22 + Math.sin(elapsed * 4.2 + i) * (0.28 + smoothAudio * 0.32)
            : 0.15 + burstProgress * 0.92 + Math.sin(i * 2.1) * 0.20;
      s.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * (radius * 0.55) - 0.18);
      s.rotation.y += dt * 2.4;
      s.rotation.x += dt * 1.7;
      const pulse = 0.65 + 0.35 * Math.sin(elapsed * 5 + i * 1.3) + (hearing ? smoothAudio * 0.35 : 0);
      s.scale.setScalar(pulse);
    });

    // Lá sen bồng bềnh cực nhẹ
    padGroup.rotation.z = Math.sin(elapsed * 1.1) * 0.025;
    padGroup.position.y = -0.66 + Math.sin(elapsed * 1.4) * 0.015;

    renderer.render(scene, camera);
  }

  function startLoop() {
    if (disposed || reducedMotion || document.hidden || rafId) return;
    lastNow = performance.now();
    const tick = (now: number) => {
      if (disposed || reducedMotion || document.hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      step(dt);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  const onVisibilityChange = () => {
    if (document.hidden) stopLoop();
    else if (!reducedMotion) startLoop();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Vẽ khung đầu tiên ngay khi mount
  applyStaticPose(initialState);
  if (!reducedMotion) startLoop();

  return {
    setState(state) {
      if (state === currentState) return;
      currentState = state;
      if (state === 'trouble') troubleTimer = 0.55;
      if (reducedMotion) applyStaticPose(state);
    },
    triggerActivation() {
      if (reducedMotion) {
        applyStaticPose(currentState);
        return;
      }
      burstTimer = BURST_DURATION;
    },
    setPointer(x, y) {
      pointerX = Math.max(-1, Math.min(1, x));
      pointerY = Math.max(-1, Math.min(1, y));
    },
    setAudioLevel(level) {
      externalAudio = Math.max(0, Math.min(1, level));
    },
    setMoving(moving) {
      if (moving === isMoving) return;
      const wasMoving = isMoving;
      isMoving = moving;
      if (wasMoving && !moving && !reducedMotion) {
        dropBounceTimer = 0.42;
      }
    },
    setReducedMotion(reduced) {
      if (reduced === reducedMotion) return;
      reducedMotion = reduced;
      if (reduced) {
        stopLoop();
        applyStaticPose(currentState);
      } else {
        startLoop();
      }
    },
    setSize(width, height) {
      if (disposed || width <= 0 || height <= 0) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      if (reducedMotion) applyStaticPose(currentState);
      else renderer.render(scene, camera);
    },
    dispose() {
      disposed = true;
      stopLoop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      shadowTex?.dispose();
      renderer.dispose();
    },
  };
}
