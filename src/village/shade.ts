// The soft shadow under what is cut out of paper and stands on the ground.
import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';

let soft: MeshBasicMaterial | undefined;
function blot() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, '#4a2c1aaa'); g.addColorStop(0.45, '#4a2c1a66'); g.addColorStop(1, '#4a2c1a00'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false });
}
export function shade(wide: number, deep: number) { const m = new Mesh(new PlaneGeometry(wide, deep), soft ??= blot()); m.rotation.x = -Math.PI / 2; m.renderOrder = -0.5; return m; }
