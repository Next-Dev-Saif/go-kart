import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';


const props = {
  smoke: ['blank-aerosol-spray-can', 1.05, 0xb988ff],
  airCannon: ['megaphone', 1.12, 0xb4ff45],
  convoy: ['low-poly-go-kart', 2.95, 0x37ffd9],
  interceptor: ['quadcopter-drone', 1.46, 0x38bdf8],
  skipDisc: ['flying-disc', 1.56, 0x67e8f9],
  railReturn: ['saw-blade', 2.1, 0xffb021],
} as const;

type Prop = keyof typeof props | 'pitDrone' | 'snare';

/** Shared GLBs for the crew, studio and active projectiles. One owner per renderer. */
export class CombatProps {
  private templates = new Map<Prop, THREE.Group>();
  private resources = new Set<{ dispose(): void }>();
  private disposed = false;

  constructor(manager: THREE.LoadingManager) {
    const loader = new GLTFLoader(manager);
    for (const id of Object.keys(props) as (keyof typeof props)[]) {
      const [file, width, color] = props[id];
      loader.load('/models/combat/' + file + '.glb', ({ scene }) => {
        const bounds = new THREE.Box3().setFromObject(scene);
        const center = bounds.getCenter(new THREE.Vector3());
        const size = bounds.getSize(new THREE.Vector3());
        scene.position.sub(center);
        const body = new THREE.Group();
        body.add(scene);
        if (id === 'railReturn') body.rotation.x = -Math.PI / 2;
        body.scale.setScalar(width / Math.max(size.x, size.y, size.z));
        const group = new THREE.Group();
        group.add(body);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(width * .49, .035, 5, 40),
          new THREE.MeshBasicMaterial({ color, toneMapped: false }));
        halo.rotation.x = Math.PI / 2;
        group.add(halo);
        if (id === 'convoy') {
          group.traverse(node => {
            if (!(node instanceof THREE.Mesh)) return;
            for (const mat of [node.material].flat()) {
              mat.transparent = true;
              mat.opacity = .57;
              mat.depthWrite = false;
              mat.color.setHex(0x61ffe3);
            }
          });
        }
        if (id === 'interceptor' || id === 'skipDisc') {
          const variant = group.clone();
          const ring = variant.children[1] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
          ring.material = halo.material.clone();
          ring.material.color.setHex(id === 'interceptor' ? 0x19ff80 : 0xff305c);
          this.resources.add(ring.material);
          this.templates.set(id === 'interceptor' ? 'pitDrone' : 'snare', variant);
        }
        group.traverse(node => {
          if (!(node instanceof THREE.Mesh)) return;
          this.resources.add(node.geometry);
          for (const material of [node.material].flat()) {
            this.resources.add(material);
            for (const value of Object.values(material)) {
              if (value instanceof THREE.Texture) this.resources.add(value);
            }
          }
        });
        if (this.disposed) return this.dispose();
        this.templates.set(id, group);
      });
    }
  }

  create(id: Prop) {
    return this.templates.get(id)?.clone() ?? new THREE.Group();
  }

  dispose() {
    this.disposed = true;
    this.templates.clear();
    this.resources.forEach(resource => resource.dispose());
    this.resources.clear();
  }
}
