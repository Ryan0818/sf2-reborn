import * as THREE from 'three';
import { ExplosionEvent, ProjectileSync, SkinId, TracerEvent } from '../types';
import { getSkinDef } from '../data/skins';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  gravity: number;
  life: number;
  maxLife: number;
  scaleGrow?: number;
}

interface TracerBeam {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface BulletHole {
  mesh: THREE.Mesh;
  life: number;
}

export class EffectsManager {
  private scene: THREE.Scene;
  private particles: Particle[] = [];
  private tracers: TracerBeam[] = [];
  private decals: BulletHole[] = [];
  private flashLights: Array<{ light: THREE.PointLight; life: number }> = [];
  private projectileMeshes = new Map<string, THREE.Group>();

  // Shared geometries
  private shardGeo = new THREE.OctahedronGeometry(0.18, 0);
  private shellGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.048, 6);
  private petalGeo = new THREE.PlaneGeometry(0.09, 0.06);
  private sparkGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
  private decalGeo = new THREE.PlaneGeometry(0.14, 0.14);
  private explosionGeo = new THREE.SphereGeometry(1, 14, 12);
  private ringGeo = new THREE.TorusGeometry(1.1, 0.08, 8, 24);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public spawnGlassShatter(x: number, y: number, z: number): void {
    const count = 14;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0xe0f8ff : 0x7dd3fc,
        transparent: true,
        opacity: 0.82,
        roughness: 0.08,
        metalness: 0.35,
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(this.shardGeo, mat);
      m.position.set(x + (Math.random() - 0.5) * 2.0, y + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 2.0);
      m.scale.set(0.6 + Math.random() * 1.1, 0.2 + Math.random() * 0.3, 0.8 + Math.random() * 1.2);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 6.5,
        vy: 1.5 + Math.random() * 4.0,
        vz: (Math.random() - 0.5) * 6.5,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        rz: (Math.random() - 0.5) * 14,
        gravity: 19,
        life: 1.1 + Math.random() * 0.5,
        maxLife: 1.6,
      });
    }
  }

  public spawnTracer(ev: TracerEvent): void {
    const start = new THREE.Vector3(ev.fromX, ev.fromY, ev.fromZ);
    const end = new THREE.Vector3(ev.toX, ev.toY, ev.toZ);
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;

    const col = new THREE.Color(ev.color);
    const geo = new THREE.CylinderGeometry(0.016, 0.022, dist, 5, 1, true);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(geo, mat);
    beam.position.copy(start).lerp(end, 0.5);
    beam.lookAt(end);
    this.scene.add(beam);
    this.tracers.push({ mesh: beam, life: 0.085, maxLife: 0.085 });

    // Brief muzzle dynamic point light
    if (this.flashLights.length < 4) {
      const skin = getSkinDef(ev.skinId);
      const pl = new THREE.PointLight(new THREE.Color(skin.muzzleColor), 4.5, 9);
      pl.position.copy(start);
      this.scene.add(pl);
      this.flashLights.push({ light: pl, life: 0.055 });
    }

    // Skin-specific firing particles (Sakura petals, Thunderbolt sparks, Golden sparks!)
    this.spawnSkinFireFx(ev.skinId, start, end.clone().sub(start).normalize());

    // Hit impact decal & sparks!
    if (ev.hitPoint) {
      const hp = ev.hitPoint;
      if (hp.surface === 'wall') {
        this.spawnBulletHole(hp.x, hp.y, hp.z, hp.nx, hp.ny, hp.nz);
      }
      const sparkCol = hp.surface === 'player' ? 0xff2a3c : hp.surface === 'glass' ? 0x7dd3fc : 0xffcc55;
      this.spawnImpactSparks(hp.x, hp.y, hp.z, sparkCol, hp.surface === 'player' ? 6 : 4);
    }
  }

  public spawnShellCasing(pos: THREE.Vector3, rightDir: THREE.Vector3): void {
    const mat = new THREE.MeshStandardMaterial({ color: 0xe6be5c, metalness: 0.9, roughness: 0.2 });
    const m = new THREE.Mesh(this.shellGeo, mat);
    m.position.copy(pos);
    this.scene.add(m);
    this.particles.push({
      mesh: m,
      vx: rightDir.x * (2.6 + Math.random() * 1.4),
      vy: 1.8 + Math.random() * 1.0,
      vz: rightDir.z * (2.6 + Math.random() * 1.4),
      rx: 18,
      ry: 12,
      rz: 15,
      gravity: 16,
      life: 0.65,
      maxLife: 0.65,
    });
  }

  private spawnSkinFireFx(skinId: SkinId, origin: THREE.Vector3, dir: THREE.Vector3): void {
    const skin = getSkinDef(skinId);
    if (!skin.particleFx) return;

    if (skin.particleFx === 'sakura') {
      for (let i = 0; i < 4; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xff9ec7 : 0xffe4ef,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
        });
        const p = new THREE.Mesh(this.petalGeo, mat);
        p.position.copy(origin).addScaledVector(dir, 0.35 + Math.random() * 0.4);
        this.scene.add(p);
        this.particles.push({
          mesh: p,
          vx: dir.x * 2 + (Math.random() - 0.5) * 2.5,
          vy: 0.8 + Math.random() * 1.4,
          vz: dir.z * 2 + (Math.random() - 0.5) * 2.5,
          rx: 5,
          ry: 7,
          rz: 4,
          gravity: 1.8, // gentle floating blossom!
          life: 1.1,
          maxLife: 1.1,
        });
      }
    } else if (skin.particleFx === 'electric' || skin.particleFx === 'gold') {
      const col = skin.particleFx === 'electric' ? 0x22f0ff : 0xffd740;
      for (let i = 0; i < 4; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 });
        const s = new THREE.Mesh(this.sparkGeo, mat);
        s.position.copy(origin).addScaledVector(dir, 0.25);
        this.scene.add(s);
        this.particles.push({
          mesh: s,
          vx: dir.x * 5 + (Math.random() - 0.5) * 4.5,
          vy: (Math.random() - 0.2) * 3.8,
          vz: dir.z * 5 + (Math.random() - 0.5) * 4.5,
          rx: 12,
          ry: 12,
          rz: 12,
          gravity: 7,
          life: 0.32,
          maxLife: 0.32,
        });
      }
    }
  }

  private spawnImpactSparks(x: number, y: number, z: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const m = new THREE.Mesh(this.sparkGeo, mat);
      m.position.set(x, y, z);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 7,
        vy: 1.5 + Math.random() * 4,
        vz: (Math.random() - 0.5) * 7,
        rx: 10,
        ry: 10,
        rz: 10,
        gravity: 17,
        life: 0.35 + Math.random() * 0.2,
        maxLife: 0.55,
      });
    }
  }

  private spawnBulletHole(x: number, y: number, z: number, nx: number, ny: number, nz: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x0d0f12,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const m = new THREE.Mesh(this.decalGeo, mat);
    m.position.set(x + nx * 0.015, y + ny * 0.015, z + nz * 0.015);
    m.lookAt(x + nx * 2, y + ny * 2, z + nz * 2);
    this.scene.add(m);
    this.decals.push({ mesh: m, life: 12 });
    if (this.decals.length > 55) {
      const old = this.decals.shift()!;
      this.scene.remove(old.mesh);
      (old.mesh.material as THREE.Material).dispose();
    }
  }

  public spawnExplosion(ev: ExplosionEvent): void {
    const mat = new THREE.MeshBasicMaterial({
      color: ev.isC4 ? 0xff5500 : 0xff9922,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const blast = new THREE.Mesh(this.explosionGeo, mat);
    blast.position.set(ev.x, ev.y, ev.z);
    blast.scale.setScalar(0.5);
    this.scene.add(blast);
    this.particles.push({
      mesh: blast,
      vx: 0,
      vy: 0.5,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      gravity: 0,
      life: ev.isC4 ? 0.75 : 0.48,
      maxLife: ev.isC4 ? 0.75 : 0.48,
      scaleGrow: ev.radius * 2.1,
    });

    const pl = new THREE.PointLight(0xff7722, 16, ev.radius * 3.5);
    pl.position.set(ev.x, ev.y + 0.8, ev.z);
    this.scene.add(pl);
    this.flashLights.push({ light: pl, life: 0.35 });

    for (let i = 0; i < (ev.isC4 ? 26 : 16); i++) {
      const pm = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xff6600 : 0x282828,
        transparent: true,
        opacity: 0.9,
      });
      const sp = new THREE.Mesh(this.shardGeo, pm);
      sp.position.set(ev.x, ev.y + 0.2, ev.z);
      sp.scale.setScalar(1.2 + Math.random() * 1.4);
      this.scene.add(sp);
      this.particles.push({
        mesh: sp,
        vx: (Math.random() - 0.5) * 16,
        vy: 3 + Math.random() * 11,
        vz: (Math.random() - 0.5) * 16,
        rx: 8,
        ry: 8,
        rz: 8,
        gravity: 16,
        life: 0.85 + Math.random() * 0.45,
        maxLife: 1.3,
      });
    }
  }

  public spawnBounceAirflow(x: number, y: number, z: number): void {
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38f8ff,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const r = new THREE.Mesh(this.ringGeo, mat);
      r.position.set(x, y + 0.4 + i * 0.5, z);
      r.rotation.x = Math.PI / 2;
      this.scene.add(r);
      this.particles.push({
        mesh: r,
        vx: 0,
        vy: 9 + i * 3,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 4,
        gravity: 0,
        life: 0.5,
        maxLife: 0.5,
        scaleGrow: 2.2,
      });
    }
  }

  public syncProjectiles(list: ProjectileSync[]): void {
    const aliveIds = new Set<string>();
    for (const p of list) {
      aliveIds.add(p.id);
      let g = this.projectileMeshes.get(p.id);
      if (!g) {
        g = new THREE.Group();
        if (p.kind === 'grenade') {
          const m = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 10, 10),
            new THREE.MeshStandardMaterial({ color: 0x3f542d, roughness: 0.5 })
          );
          const glow = new THREE.Mesh(
            new THREE.SphereGeometry(0.15, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0xff4422, transparent: true, opacity: 0.4 })
          );
          g.add(m, glow);
        } else if (p.kind === 'crossbow') {
          const bolt = new THREE.Mesh(
            new THREE.CylinderGeometry(0.018, 0.018, 0.7, 6),
            new THREE.MeshBasicMaterial({ color: 0x38f8ff })
          );
          bolt.rotation.x = Math.PI / 2;
          g.add(bolt);
        } else {
          // Spinning throwing knife
          const blade = new THREE.Mesh(
            new THREE.BoxGeometry(0.04, 0.08, 0.44),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.15 })
          );
          g.add(blade);
        }
        this.scene.add(g);
        this.projectileMeshes.set(p.id, g);
      }
      g.position.set(p.x, p.y, p.z);
      if (p.kind === 'crossbow') {
        g.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      } else {
        g.rotation.x += 0.35;
        g.rotation.y += 0.2;
      }
    }
    for (const [id, mesh] of this.projectileMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(mesh);
        this.projectileMeshes.delete(id);
      }
    }
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      p.mesh.rotation.z += p.rz * dt;
      if (p.scaleGrow) {
        p.mesh.scale.addScalar(p.scaleGrow * dt);
      }
      const mat = p.mesh.material as THREE.Material & { opacity?: number };
      if (typeof mat.opacity === 'number') {
        mat.opacity = Math.max(0, (p.life / p.maxLife) * 0.88);
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
        continue;
      }
      (t.mesh.material as THREE.MeshBasicMaterial).opacity = t.life / t.maxLife;
    }

    for (let i = this.flashLights.length - 1; i >= 0; i--) {
      const fl = this.flashLights[i];
      fl.life -= dt;
      if (fl.life <= 0) {
        this.scene.remove(fl.light);
        this.flashLights.splice(i, 1);
      }
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.decals.splice(i, 1);
      }
    }
  }

  public clear(): void {
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
    for (const t of this.tracers) {
      this.scene.remove(t.mesh);
      t.mesh.geometry.dispose();
      (t.mesh.material as THREE.Material).dispose();
    }
    this.tracers = [];
    for (const d of this.decals) {
      this.scene.remove(d.mesh);
      (d.mesh.material as THREE.Material).dispose();
    }
    this.decals = [];
    for (const fl of this.flashLights) {
      this.scene.remove(fl.light);
    }
    this.flashLights = [];
    for (const m of this.projectileMeshes.values()) {
      this.scene.remove(m);
    }
    this.projectileMeshes.clear();
  }
}
