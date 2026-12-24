import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
}

interface TransientBeam {
  mesh: THREE.Mesh;
  ttl: number;
  maxTtl: number;
}

interface TransientCluster {
  group: THREE.Group;
  ttl: number;
  maxTtl: number;
  targetY: number;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);
const _beamDir = new THREE.Vector3();
const _beamMid = new THREE.Vector3();

/**
 * Zero-GC pooled 3D particle, atmospheric weather, beam tracer, and eruption VFX engine.
 */
export class VfxSystem {
  public readonly group = new THREE.Group();
  private readonly maxBurst = 260;
  private burstPool: ParticleSlot[] = [];
  private burstCursor = 0;
  private burstMesh: THREE.InstancedMesh;

  private readonly maxWeather = 280;
  private weatherPositions: Float32Array;
  private weatherSpeeds: Float32Array;
  private weatherPoints: THREE.Points;
  private weatherMat: THREE.PointsMaterial;
  private weatherMode: 'none' | 'snow' | 'embers' | 'bubbles' | 'cosmic' | 'spores' | 'data' = 'none';

  private beams: TransientBeam[] = [];
  private clusters: TransientCluster[] = [];
  private beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
  private spikeGeo = new THREE.ConeGeometry(0.45, 1, 5);
  private pillarGeo = new THREE.CylinderGeometry(0.75, 1.0, 1, 12, 1, true);

  constructor() {
    this.group.name = 'VfxSystemGroup';

    const geo = new THREE.OctahedronGeometry(0.16, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.burstMesh = new THREE.InstancedMesh(geo, mat, this.maxBurst);
    this.burstMesh.frustumCulled = false;
    this.burstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < this.maxBurst; i++) {
      this.burstPool.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        gravity: 16,
        r: 1,
        g: 1,
        b: 1,
      });
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, _dummy.matrix);
      this.burstMesh.setColorAt(i, _color.setHex(0x2de2ff));
    }
    this.burstMesh.instanceMatrix.needsUpdate = true;
    if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;
    this.group.add(this.burstMesh);

    // Pooled weather particle cloud
    this.weatherPositions = new Float32Array(this.maxWeather * 3);
    this.weatherSpeeds = new Float32Array(this.maxWeather);
    for (let i = 0; i < this.maxWeather; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.weatherPositions[i * 3 + 1] = Math.random() * 26;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
      this.weatherSpeeds[i] = 0.6 + Math.random() * 1.1;
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));
    this.weatherMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.34,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.weatherPoints = new THREE.Points(wGeo, this.weatherMat);
    this.weatherPoints.frustumCulled = false;
    this.weatherPoints.visible = false;
    this.group.add(this.weatherPoints);
  }

  public setWeather(
    mode: 'none' | 'snow' | 'embers' | 'bubbles' | 'cosmic' | 'spores' | 'data'
  ): void {
    this.weatherMode = mode;
    this.weatherPoints.visible = mode !== 'none';
    switch (mode) {
      case 'snow':
        this.weatherMat.color.setHex(0xe8f7ff);
        this.weatherMat.size = 0.36;
        this.weatherMat.opacity = 0.8;
        break;
      case 'embers':
        this.weatherMat.color.setHex(0xff7426);
        this.weatherMat.size = 0.32;
        this.weatherMat.opacity = 0.88;
        break;
      case 'bubbles':
        this.weatherMat.color.setHex(0x7be0ff);
        this.weatherMat.size = 0.3;
        this.weatherMat.opacity = 0.65;
        break;
      case 'cosmic':
        this.weatherMat.color.setHex(0xc882ff);
        this.weatherMat.size = 0.42;
        this.weatherMat.opacity = 0.85;
        break;
      case 'spores':
        this.weatherMat.color.setHex(0x4dffaa);
        this.weatherMat.size = 0.36;
        this.weatherMat.opacity = 0.78;
        break;
      case 'data':
        this.weatherMat.color.setHex(0xff3b7d);
        this.weatherMat.size = 0.34;
        this.weatherMat.opacity = 0.82;
        break;
      default:
        break;
    }
  }

  public emitBurst(
    pos: THREE.Vector3,
    hexColor: number,
    count = 14,
    speed = 9,
    gravity = 16,
    scale = 1.0
  ): void {
    _color.setHex(hexColor);
    for (let n = 0; n < count; n++) {
      const slot = this.burstPool[this.burstCursor];
      this.burstCursor = (this.burstCursor + 1) % this.maxBurst;
      const theta = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.15) * Math.PI * 0.6;
      const spd = speed * (0.45 + Math.random() * 0.85);
      slot.active = true;
      slot.x = pos.x + (Math.random() - 0.5) * 0.4;
      slot.y = Math.max(0.2, pos.y + 0.5 + (Math.random() - 0.5) * 0.4);
      slot.z = pos.z + (Math.random() - 0.5) * 0.4;
      slot.vx = Math.cos(theta) * Math.cos(elev) * spd;
      slot.vy = Math.abs(Math.sin(elev)) * spd + 2.2;
      slot.vz = Math.sin(theta) * Math.cos(elev) * spd;
      slot.maxLife = 0.38 + Math.random() * 0.42;
      slot.life = slot.maxLife;
      slot.size = scale * (0.65 + Math.random() * 0.9);
      slot.gravity = gravity;
      slot.r = _color.r;
      slot.g = _color.g;
      slot.b = _color.b;
    }
  }

  public emitBeam(
    start: THREE.Vector3,
    end: THREE.Vector3,
    hexColor: number,
    radius = 0.08,
    duration = 0.16
  ): void {
    _beamDir.subVectors(end, start);
    const len = _beamDir.length();
    if (len < 0.05) return;
    _beamMid.addVectors(start, end).multiplyScalar(0.5);
    const mat = new THREE.MeshBasicMaterial({
      color: hexColor,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.beamGeo, mat);
    mesh.position.copy(_beamMid);
    mesh.scale.set(radius, len, radius);
    mesh.quaternion.setFromUnitVectors(_up, _beamDir.normalize());
    this.group.add(mesh);
    this.beams.push({ mesh, ttl: duration, maxTtl: duration });
    if (this.beams.length > 36) {
      const old = this.beams.shift()!;
      this.group.remove(old.mesh);
      (old.mesh.material as THREE.Material).dispose();
    }
  }

  public emitSpikeRing(
    center: THREE.Vector3,
    radius: number,
    hexColor: number,
    count = 12,
    height = 2.8,
    duration = 0.85
  ): void {
    const grp = new THREE.Group();
    grp.position.set(center.x, center.y - height * 0.45, center.z);
    const mat = new THREE.MeshStandardMaterial({
      color: hexColor,
      emissive: hexColor,
      emissiveIntensity: 1.6,
      transparent: true,
      opacity: 0.92,
      roughness: 0.25,
    });
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const spike = new THREE.Mesh(this.spikeGeo, mat);
      spike.scale.set(1.0 + (i % 2) * 0.3, height * (0.8 + (i % 3) * 0.18), 1.0);
      spike.position.set(Math.cos(a) * radius, height * 0.5, Math.sin(a) * radius);
      spike.rotation.z = -Math.cos(a) * 0.22;
      spike.rotation.x = Math.sin(a) * 0.22;
      grp.add(spike);
    }
    this.group.add(grp);
    this.clusters.push({ group: grp, ttl: duration, maxTtl: duration, targetY: center.y });
    if (this.clusters.length > 16) {
      const old = this.clusters.shift()!;
      this.disposeCluster(old.group);
    }
  }

  public emitPillar(
    pos: THREE.Vector3,
    radius: number,
    height: number,
    hexColor: number,
    duration = 0.9
  ): void {
    const grp = new THREE.Group();
    grp.position.set(pos.x, pos.y, pos.z);
    const mat = new THREE.MeshBasicMaterial({
      color: hexColor,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const cyl = new THREE.Mesh(this.pillarGeo, mat);
    cyl.scale.set(radius, height, radius);
    cyl.position.y = height * 0.5;
    grp.add(cyl);
    this.group.add(grp);
    this.clusters.push({ group: grp, ttl: duration, maxTtl: duration, targetY: pos.y });
    if (this.clusters.length > 16) {
      const old = this.clusters.shift()!;
      this.disposeCluster(old.group);
    }
  }

  private disposeCluster(grp: THREE.Group): void {
    this.group.remove(grp);
    const disposed = new Set<THREE.Material>();
    grp.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.Material && !disposed.has(obj.material)) {
        disposed.add(obj.material);
        obj.material.dispose();
      }
    });
  }

  public clearTransient(): void {
    for (const b of this.beams) {
      this.group.remove(b.mesh);
      (b.mesh.material as THREE.Material).dispose();
    }
    this.beams = [];
    for (const c of this.clusters) {
      this.disposeCluster(c.group);
    }
    this.clusters = [];
  }

  public update(dt: number, anchorPos: THREE.Vector3, elapsed: number): void {
    // Update transient beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.ttl -= dt;
      if (b.ttl <= 0) {
        this.group.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        this.beams.splice(i, 1);
      } else {
        const frac = b.ttl / b.maxTtl;
        (b.mesh.material as THREE.MeshBasicMaterial).opacity = frac * 0.92;
      }
    }

    // Update transient spike rings & pillars
    for (let i = this.clusters.length - 1; i >= 0; i--) {
      const c = this.clusters[i];
      c.ttl -= dt;
      if (c.ttl <= 0) {
        this.disposeCluster(c.group);
        this.clusters.splice(i, 1);
      } else {
        const frac = c.ttl / c.maxTtl;
        c.group.position.y = THREE.MathUtils.lerp(c.group.position.y, c.targetY, Math.min(1, dt * 16));
        if (frac < 0.35) {
          c.group.traverse((obj) => {
            if (obj instanceof THREE.Mesh && 'opacity' in obj.material) {
              (obj.material as THREE.MeshBasicMaterial).opacity = (frac / 0.35) * 0.85;
            }
          });
        }
      }
    }

    // Update burst instances
    let anyDirty = false;
    for (let i = 0; i < this.maxBurst; i++) {
      const p = this.burstPool[i];
      if (!p.active) continue;
      anyDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.burstMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy = -p.vy * 0.35;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
      const frac = Math.max(0.01, p.life / p.maxLife);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(elapsed * 4 + i, elapsed * 3 + i, 0);
      _dummy.scale.setScalar(p.size * frac);
      _dummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, _dummy.matrix);
      _color.setRGB(p.r, p.g, p.b);
      this.burstMesh.setColorAt(i, _color);
    }
    if (anyDirty) {
      this.burstMesh.instanceMatrix.needsUpdate = true;
      if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;
    }

    // Update ambient weather particles around player
    if (this.weatherMode !== 'none') {
      const posArr = this.weatherPositions;
      for (let i = 0; i < this.maxWeather; i++) {
        const idx = i * 3;
        const spd = this.weatherSpeeds[i];
        if (this.weatherMode === 'snow') {
          posArr[idx] += Math.sin(elapsed + i) * 2.4 * dt;
          posArr[idx + 1] -= 5.8 * spd * dt;
          posArr[idx + 2] += 3.2 * dt;
        } else if (this.weatherMode === 'embers' || this.weatherMode === 'bubbles') {
          posArr[idx] += Math.sin(elapsed * 1.4 + i) * 1.5 * dt;
          posArr[idx + 1] += (this.weatherMode === 'embers' ? 3.8 : 2.6) * spd * dt;
          posArr[idx + 2] += Math.cos(elapsed + i) * 1.2 * dt;
        } else if (this.weatherMode === 'data') {
          posArr[idx + 1] -= 9.5 * spd * dt;
        } else {
          // cosmic or spores gentle drift
          posArr[idx] += Math.sin(elapsed * 0.8 + i) * 1.4 * dt;
          posArr[idx + 1] += Math.cos(elapsed * 0.7 + i * 0.5) * 0.8 * dt;
          posArr[idx + 2] += Math.cos(elapsed * 0.9 + i) * 1.4 * dt;
        }

        // Wrap around player box (70x26x70)
        if (posArr[idx + 1] < 0.3) posArr[idx + 1] = 25;
        if (posArr[idx + 1] > 26) posArr[idx + 1] = 0.5;
        if (posArr[idx] - anchorPos.x > 40) posArr[idx] -= 80;
        if (posArr[idx] - anchorPos.x < -40) posArr[idx] += 80;
        if (posArr[idx + 2] - anchorPos.z > 40) posArr[idx + 2] -= 80;
        if (posArr[idx + 2] - anchorPos.z < -40) posArr[idx + 2] += 80;
      }
      (this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}
