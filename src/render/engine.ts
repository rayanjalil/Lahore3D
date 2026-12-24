// Renderer, camera, sun cascades and quality settings.
import * as THREE from 'three';
import { Post } from './post';
import { Sky } from './sky';
import { U } from './globals';
export interface Quality { name: string; scale: number; msaa: number; shadow: number; cascades: number; near: number; mid: number; far: number; ao: boolean; crowd: number; traffic: number; grass: number; tex: number; props: number }
export const QUALITY: Record<string, Quality> = {
  low: { name: 'Low', scale: .7, msaa: 0, shadow: 1024, cascades: 2, near: 150, mid: 560, far: 3200, ao: false, crowd: .45, traffic: .5, grass: 0, tex: 256, props: .6 },
  medium: { name: 'Medium', scale: .85, msaa: 2, shadow: 1536, cascades: 3, near: 190, mid: 750, far: 4200, ao: true, crowd: .7, traffic: .75, grass: .5, tex: 512, props: .8 },
  high: { name: 'High', scale: 1, msaa: 4, shadow: 2048, cascades: 3, near: 235, mid: 950, far: 5200, ao: true, crowd: 1, traffic: 1, grass: 1, tex: 512, props: 1 },
  ultra: { name: 'Ultra', scale: 1.35, msaa: 4, shadow: 3072, cascades: 3, near: 300, mid: 1250, far: 7000, ao: true, crowd: 1.35, traffic: 1.25, grass: 1.4, tex: 1024, props: 1.35 },
};
export class Engine {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(58, 1, .12, 16000); post: Post; sky: Sky; suns: THREE.DirectionalLight[] = []; hemi = new THREE.AmbientLight(0xffffff, 0); q: Quality; dyn = 1; frame = 0; private half = [16, 62, 260]; reversed: boolean; private cst = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; cascadeDirty = true;
  constructor(canvas: HTMLCanvasElement, q: Quality) {
    this.q = q; this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', reversedDepthBuffer: true, stencil: false } as any); const r = this.r; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; this.reversed = (r as any).capabilities?.reversedDepthBuffer ?? false; if (!this.reversed) this.cam.near = .3; this.scene.fog = new THREE.FogExp2(0, 1); this.post = new Post(r); this.sky = new Sky(r, this.scene); this.scene.add(this.sky.dome, this.hemi); this.setQuality(q);
  }
  setQuality(q: Quality) { this.q = q; for (const s of this.suns) { this.scene.remove(s, s.target); s.shadow.map?.dispose(); s.dispose(); } this.suns = []; for (let i = 0; i < q.cascades; i++) { const l = new THREE.DirectionalLight(0xffffff, 1); l.castShadow = true; l.shadow.mapSize.set(q.shadow, q.shadow); l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; const h = this.half[i + (q.cascades === 2 && i === 1 ? 0 : 0)]; Object.assign(l.shadow.camera, { left: -h, right: h, top: h, bottom: -h, near: 1, far: 900 }); l.shadow.bias = [-.00012, -.00025, -.0006][i]; l.shadow.normalBias = [.018, .05, .16][i]; if (this.reversed) l.shadow.bias *= -1; this.suns.push(l); this.scene.add(l, l.target); } this.post.samples = q.msaa; this.post.aoOn = q.ao; this.resize(); this.cascadeDirty = true; }
  resize() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.applyScale(); }
  applyScale() { const k = this.q.scale * this.dyn; this.post.size(innerWidth * k * Math.min(1.5, Math.max(1, devicePixelRatio * .62)), innerHeight * k * Math.min(1.5, Math.max(1, devicePixelRatio * .62))); }
  /** sun-aligned orthographic shadow cascades snapped to texels; distant ones refresh less often */
  private cascades() {
    const L = this.sky.lightDir, cp = this.cam.position, f = new THREE.Vector3(); this.cam.getWorldDirection(f); f.y *= .25; f.normalize(); const up = Math.abs(L.y) > .99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4().lookAt(L, new THREE.Vector3(), up), inv = m.clone().invert();
    this.suns.forEach((s, i) => { const h = this.half[i], due = this.cascadeDirty || i === 0 || (i === 1 ? this.frame % 2 === 0 : this.frame % 6 === 1); s.color.copy(this.sky.light); s.intensity = Math.PI * .98; if (!due) return; const c = cp.clone().addScaledVector(f, h * .72).applyMatrix4(inv), tx = (2 * h) / this.q.shadow; c.x = Math.round(c.x / tx) * tx; c.y = Math.round(c.y / tx) * tx; c.applyMatrix4(m); this.cst[i].copy(c); s.target.position.copy(c); s.position.copy(c).addScaledVector(L, 450); s.updateMatrixWorld(); s.target.updateMatrixWorld(); s.shadow.needsUpdate = true; }); this.cascadeDirty = false;
  }
  render(hook?: () => void) { this.frame++; this.r.info.reset(); this.cam.updateMatrixWorld(); this.cascades(); this.hemi.color.copy(this.sky.ambient); this.hemi.intensity = 0; this.post.grade.exposure = U.uExpose.value = this.sky.exposure; this.scene.environmentIntensity = 1; this.post.render(this.scene, this.cam, hook); }
}
