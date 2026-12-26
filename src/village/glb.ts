// Reads a model and brings it to its size and onto its feet. Fetched only if src/village/models.ts names a model.
import { Box3, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export async function load(url: string, { high, foot = [0.5, 0.5], turn = 0 }: { high: number; foot?: [number, number]; turn?: number }) {
  const { scene } = await new GLTFLoader().loadAsync(url), all = new Group(); scene.rotation.y += turn; scene.updateMatrixWorld(true);
  const box = new Box3().setFromObject(scene), size = box.getSize(new Vector3()), k = high / size.y;
  scene.position.x -= box.min.x + size.x * foot[0]; scene.position.y -= box.min.y; scene.position.z -= box.min.z + size.z * foot[1];
  const scaled = new Group(); scaled.scale.setScalar(k); scaled.add(scene); all.add(scaled); all.traverse(o => { if (o instanceof Mesh) o.castShadow = o.receiveShadow = true; }); return all;
}
