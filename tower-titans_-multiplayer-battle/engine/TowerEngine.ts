
import * as THREE from 'three';
import { gsap } from 'gsap';

export interface BlockData {
  mesh: THREE.Mesh;
  dimension: { width: number, height: number, depth: number };
  position: { x: number, y: number, z: number };
  state: 'active' | 'stopped' | 'missed';
  index: number;
}

export class TowerEngine {
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private renderer: THREE.WebGLRenderer;
  private blocks: BlockData[] = [];
  private group: THREE.Group;
  private container: HTMLElement;
  
  private activeBlock: BlockData | null = null;
  private direction: number = 0.15;
  private speed: number = 0.15;
  private colorOffset: number = Math.random() * 100;

  public onGameOver: (score: number) => void;
  public onScoreUpdate: (score: number) => void;

  constructor(container: HTMLElement, onScoreUpdate: (s: number) => void, onGameOver: (s: number) => void) {
    this.container = container;
    this.onScoreUpdate = onScoreUpdate;
    this.onGameOver = onGameOver;

    const width = container.clientWidth;
    const height = container.clientHeight;

    this.scene = new THREE.Scene();
    this.group = new THREE.Group();
    this.scene.add(this.group);

    const aspect = width / height;
    const d = 15;
    this.camera = new THREE.OrthographicCamera(-d * aspect, d * aspect, d, -d, -100, 1000);
    this.camera.position.set(20, 20, 20);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(this.renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.6);
    dirLight.position.set(10, 20, 10);
    this.scene.add(dirLight);

    this.initGame();
    this.animate();

    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = () => {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const aspect = width / height;
    const d = 15;
    this.camera.left = -d * aspect;
    this.camera.right = d * aspect;
    this.camera.top = d;
    this.camera.bottom = -d;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private initGame() {
    // Ground block
    this.addBlock(10, 2, 10, 0, 0, 0, true);
    this.spawnNextBlock();
  }

  private addBlock(w: number, h: number, d: number, x: number, y: number, z: number, stopped: boolean = false) {
    const index = this.blocks.length;
    const color = this.getBlockColor(index);
    const geometry = new THREE.BoxGeometry(w, h, d);
    const material = new THREE.MeshPhongMaterial({ color });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    
    this.group.add(mesh);
    const block: BlockData = {
      mesh,
      dimension: { width: w, height: h, depth: d },
      position: { x, y, z },
      state: stopped ? 'stopped' : 'active',
      index
    };
    this.blocks.push(block);
    return block;
  }

  private getBlockColor(index: number) {
    const offset = index + this.colorOffset;
    const r = Math.sin(0.3 * offset) * 55 + 200;
    const g = Math.sin(0.3 * offset + 2) * 55 + 200;
    const b = Math.sin(0.3 * offset + 4) * 55 + 200;
    return new THREE.Color(r / 255, g / 255, b / 255);
  }

  private spawnNextBlock() {
    const last = this.blocks[this.blocks.length - 1];
    const index = this.blocks.length;
    const workingPlane = index % 2 === 0 ? 'x' : 'z';
    const h = 2;
    const y = index * h;
    
    // Spawn off-screen
    const spawnPos = { x: last.position.x, y, z: last.position.z };
    spawnPos[workingPlane] = index % 2 === 0 ? -12 : 12;

    this.activeBlock = this.addBlock(
      last.dimension.width, 
      h, 
      last.dimension.depth, 
      spawnPos.x, spawnPos.y, spawnPos.z,
      false
    );

    this.speed = 0.15 + (index * 0.005);
    if (this.speed > 0.6) this.speed = 0.6;
    this.direction = index % 2 === 0 ? this.speed : -this.speed;

    this.updateCamera(y);
  }

  private updateCamera(y: number) {
    gsap.to(this.camera.position, { y: y + 20, duration: 0.5, ease: "power2.out" });
    // Keep looking a bit ahead of the tower
    const lookAtPos = new THREE.Vector3(0, y, 0);
    this.camera.lookAt(lookAtPos);
  }

  public placeBlock() {
    if (!this.activeBlock || this.activeBlock.state !== 'active') return;

    const prev = this.blocks[this.blocks.length - 2];
    const plane = this.activeBlock.index % 2 === 0 ? 'x' : 'z';
    const dim = plane === 'x' ? 'width' : 'depth';
    
    const diff = this.activeBlock.position[plane] - prev.position[plane];
    const overlap = prev.dimension[dim] - Math.abs(diff);

    if (overlap <= 0) {
      this.handleMiss();
      return;
    }

    // Snipping logic
    const newWidth = plane === 'x' ? overlap : this.activeBlock.dimension.width;
    const newDepth = plane === 'z' ? overlap : this.activeBlock.dimension.depth;
    const newX = plane === 'x' ? prev.position.x + diff / 2 : this.activeBlock.position.x;
    const newZ = plane === 'z' ? prev.position.z + diff / 2 : this.activeBlock.position.z;

    // Update active block to represent the placed piece
    this.activeBlock.mesh.scale[plane] = overlap / prev.dimension[dim];
    this.activeBlock.mesh.position[plane] = newX;
    this.activeBlock.dimension.width = newWidth;
    this.activeBlock.dimension.depth = newDepth;
    this.activeBlock.position.x = newX;
    this.activeBlock.position.z = newZ;
    this.activeBlock.state = 'stopped';

    this.onScoreUpdate(this.blocks.length - 1);
    this.spawnNextBlock();
  }

  private handleMiss() {
    this.activeBlock!.state = 'missed';
    gsap.to(this.activeBlock!.mesh.position, {
      y: "-=30",
      duration: 1,
      ease: "power2.in",
      onComplete: () => {
        this.onGameOver(this.blocks.length - 2);
      }
    });
  }

  private animate = () => {
    requestAnimationFrame(this.animate);
    
    if (this.activeBlock && this.activeBlock.state === 'active') {
      const plane = this.activeBlock.index % 2 === 0 ? 'x' : 'z';
      this.activeBlock.position[plane] += this.direction;
      this.activeBlock.mesh.position[plane] = this.activeBlock.position[plane];

      if (Math.abs(this.activeBlock.position[plane]) > 12) {
        this.direction *= -1;
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  public destroy() {
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }
}
