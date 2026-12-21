import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export type GoldPiece = { square: string; type: "k" | "q" | "r" | "b" | "n" | "p"; color: "w" | "b" };
type Props = { pieces: GoldPiece[]; flipped?: boolean };
type SceneBundle = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  models: THREE.Group[];
  resizeObserver: ResizeObserver;
  resize: () => void;
};

const profiles: Record<GoldPiece["type"], [number, number][]> = {
  p: [[0,.08],[.32,.08],[.38,.13],[.34,.19],[.22,.25],[.18,.42],[.25,.55],[.2,.68],[0,.72]],
  r: [[0,.08],[.34,.08],[.4,.14],[.32,.2],[.27,.68],[.37,.72],[.38,.84],[.29,.84],[.29,.96],[0,.96]],
  b: [[0,.08],[.34,.08],[.39,.15],[.28,.22],[.2,.38],[.13,.56],[.2,.72],[.14,.84],[0,.9]],
  q: [[0,.08],[.35,.08],[.4,.15],[.28,.23],[.22,.42],[.34,.6],[.25,.74],[.32,.83],[0,.88]],
  k: [[0,.08],[.36,.08],[.4,.15],[.28,.22],[.22,.42],[.3,.62],[.2,.8],[.22,.9],[0,.94]],
  n: [[0,.08],[.35,.08],[.4,.15],[.28,.23],[.22,.42],[.28,.58],[.16,.75],[0,.8]]
};

function createWoodTexture(light: boolean, anisotropy: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const gradient = context.createLinearGradient(0,0,512,512);
  if (light) {
    gradient.addColorStop(0,"#f0dfbd");
    gradient.addColorStop(.48,"#d9c094");
    gradient.addColorStop(1,"#b99b6d");
  } else {
    gradient.addColorStop(0,"#805737");
    gradient.addColorStop(.52,"#59391f");
    gradient.addColorStop(1,"#352014");
  }
  context.fillStyle = gradient;
  context.fillRect(0,0,512,512);
  for (let i=0;i<46;i++) {
    const x = (i*73+19)%512;
    context.beginPath();
    context.moveTo(x,0);
    context.bezierCurveTo(x+Math.sin(i*1.7)*18,150,x+Math.cos(i*.8)*14,340,x+Math.sin(i*2.1)*11,512);
    context.strokeStyle = light
      ? `rgba(105,70,34,${.025+(i%4)*.012})`
      : `rgba(18,9,4,${.055+(i%4)*.018})`;
    context.lineWidth = i%7===0 ? 3 : 1.2;
    context.stroke();
  }
  for (let i=0;i<4;i++) {
    const x=65+i*127, y=82+(i%2)*260;
    context.beginPath();
    context.ellipse(x,y,13,5,-.3,0,Math.PI*2);
    context.strokeStyle=light ? "rgba(116,79,39,.13)" : "rgba(18,9,4,.2)";
    context.lineWidth=2;
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

function disposeObject(object: THREE.Object3D) {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => {
      const standard = material as THREE.MeshStandardMaterial;
      [standard.map,standard.alphaMap,standard.aoMap,standard.bumpMap,standard.displacementMap,
        standard.emissiveMap,standard.lightMap,standard.metalnessMap,standard.normalMap,standard.roughnessMap]
        .forEach((texture) => texture?.dispose());
      material?.dispose();
    });
  });
}

function makePiece(piece: GoldPiece) {
  const group = new THREE.Group();
  const light = piece.color === "w";
  const gold = new THREE.MeshPhysicalMaterial({
    color: light ? 0xf1f4f8 : 0x111722,
    metalness: .96, roughness: light ? .2 : .29,
    clearcoat: .82, clearcoatRoughness: .14, envMapIntensity: 1.45
  });
  const bright = new THREE.MeshPhysicalMaterial({
    color: light ? 0xffffff : 0x566273,
    metalness: .99, roughness: .15, clearcoat: 1,
    clearcoatRoughness: .1, envMapIntensity: 1.6
  });
  const dark = new THREE.MeshPhysicalMaterial({
    color: light ? 0xaab5c3 : 0x03070d,
    metalness: .93, roughness: .25, clearcoat: .7,
    clearcoatRoughness: .18, envMapIntensity: 1.3
  });
  const addLathe = (points: [number, number][], material: THREE.Material) => {
    const geometry = new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 64);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const addMesh = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], rotation?: [number, number, number]) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    if (rotation) mesh.rotation.set(...rotation);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  addLathe([[0,.025],[.34,.025],[.4,.055],[.4,.095],[.36,.13],[.31,.15],[.31,.19],[.25,.22],[0,.22]], dark);
  addLathe([[0,.16],[.28,.16],[.31,.2],[.27,.24],[.2,.28],[.16,.32],[0,.34]], bright);
  addLathe(profiles[piece.type].map(([r,y]) => [r, y + .26] as [number, number]), gold);
  addLathe([[0,.25],[.22,.25],[.25,.28],[.22,.32],[0,.32]], bright);
  // Fine silver and graphite bands keep the classic white-versus-black chess identity.
  for (const [radius, tube, y] of [[.355,.012,.105],[.285,.009,.205],[.225,.008,.315]] as const) {
    addMesh(new THREE.TorusGeometry(radius,tube,10,64),bright,[0,y,0],[Math.PI/2,0,0]);
  }

  if (piece.type === "k") {
    addLathe([[0,1.13],[.1,1.13],[.12,1.17],[.08,1.21],[0,1.21]], bright);
    addMesh(new THREE.BoxGeometry(.075,.36,.075), bright, [0,1.36,0]);
    addMesh(new THREE.BoxGeometry(.25,.075,.075), bright, [0,1.39,0]);
  } else if (piece.type === "q") {
    addLathe([[0,1.08],[.12,1.08],[.15,1.13],[.1,1.17],[0,1.17]], bright);
    for (let i=0;i<7;i++) {
      const angle = i * Math.PI * 2 / 7;
      addMesh(new THREE.SphereGeometry(.065,20,16), bright, [Math.cos(angle)*.25,1.12,Math.sin(angle)*.25]);
      addMesh(new THREE.ConeGeometry(.045,.16,12), bright, [Math.cos(angle)*.25,1.2,Math.sin(angle)*.25]);
    }
  } else if (piece.type === "r") {
    addMesh(new THREE.CylinderGeometry(.31,.31,.12,4), bright, [0,1.2,0], [0,Math.PI/4,0]);
    for (let i=0;i<4;i++) {
      const angle=i*Math.PI/2;
      addMesh(new THREE.BoxGeometry(.13,.17,.13), gold, [Math.cos(angle)*.2,1.32,Math.sin(angle)*.2]);
    }
  } else if (piece.type === "b") {
    addMesh(new THREE.SphereGeometry(.075,20,16), bright, [0,1.19,0]);
    addMesh(new THREE.BoxGeometry(.035,.52,.055), dark, [.015,.83,.13], [0,0,-.28]);
    addMesh(new THREE.TorusGeometry(.16,.025,10,40), bright, [0,.92,0]);
  } else if (piece.type === "n") {
    // A sculpted equine silhouette: sloped neck, elongated head, muzzle, ears, mane and visible eyes.
    addMesh(new THREE.CapsuleGeometry(.145,.48,8,18), gold, [-.015,.82,-.015], [0,0,-.48]);
    const skull = addMesh(new THREE.SphereGeometry(.205,32,24), bright, [.055,1.12,.035]);
    skull.scale.set(.78,1.16,1.34);
    const muzzle = addMesh(new THREE.SphereGeometry(.13,24,18), gold, [.055,1.02,.235]);
    muzzle.scale.set(.82,.72,1.2);
    addMesh(new THREE.SphereGeometry(.105,20,16), dark, [.055,.97,.32]);
    addMesh(new THREE.ConeGeometry(.065,.22,5), bright, [-.09,1.39,-.015], [0,0,-.16]);
    addMesh(new THREE.ConeGeometry(.065,.22,5), bright, [.17,1.37,.005], [0,0,.18]);
    addMesh(new THREE.SphereGeometry(.028,14,12), dark, [.205,1.17,.17]);
    addMesh(new THREE.SphereGeometry(.028,14,12), dark, [-.095,1.17,.17]);
    for (let i=0;i<5;i++) {
      const mane = addMesh(new THREE.ConeGeometry(.055,.19,7), bright, [-.14,1.08-i*.095,-.08-i*.015], [0,0,-.42]);
      mane.scale.set(.8,1,.8);
    }
    addMesh(new THREE.TorusGeometry(.17,.018,8,32), bright, [0,.48,0], [Math.PI/2,0,0]);
  } else {
    addMesh(new THREE.SphereGeometry(.19,24,18), bright, [0,1.06,0]);
  }
  return group;
}

export default function GoldChessScene({ pieces, flipped = false }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const bundle = useRef<SceneBundle | null>(null);
  const pieceKey = pieces.map((piece) => piece.square + piece.type + piece.color).join("|") + (flipped ? "b" : "w");

  // Create WebGL exactly once for this mounted board. A move must never recreate the renderer.
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha:true, antialias:true, powerPreference:"low-power" });
    } catch {
      root.parentElement?.classList.remove("webgl-ready");
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setClearColor(0x000000,0);
    renderer.domElement.className = "gold-webgl-canvas";
    root.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-4.05,4.05,4.05,-4.05,.1,40);
    const elevation = Math.PI/3;
    camera.position.set(0,10,10/Math.tan(elevation));
    camera.up.set(0,1,0);
    camera.lookAt(0,0,0);

    const room = new RoomEnvironment();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environmentMap = pmrem.fromScene(room,.04).texture;
    scene.environment = environmentMap;
    pmrem.dispose();
    disposeObject(room);

    scene.add(new THREE.HemisphereLight(0xffe7b0,0x26180c,1.55));
    const key = new THREE.DirectionalLight(0xffe0a0,3.2);
    key.position.set(-4,9,6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024,1024);
    key.shadow.camera.left=-5; key.shadow.camera.right=5;
    key.shadow.camera.top=5; key.shadow.camera.bottom=-5;
    key.shadow.bias=-.0003;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff,1.65);
    fill.position.set(5,7,4);
    scene.add(fill);
    // A true 3D board sits beneath the HTML interaction grid. Its depth is
    // compensated for the camera elevation so every projected square stays aligned.
    const boardRoot = new THREE.Group();
    const boardDepth = 1 / Math.sin(elevation);
    const lightWoodTexture = createWoodTexture(true,renderer.capabilities.getMaxAnisotropy());
    const darkWoodTexture = createWoodTexture(false,renderer.capabilities.getMaxAnisotropy());
    const walnut = new THREE.MeshPhysicalMaterial({ color:0x321b10, roughness:.48, metalness:.08, clearcoat:.28, clearcoatRoughness:.38, map:darkWoodTexture });
    const ivory = new THREE.MeshPhysicalMaterial({ color:0xe8d5ad, roughness:.58, metalness:.02, clearcoat:.16, map:lightWoodTexture });
    const darkWalnut = new THREE.MeshPhysicalMaterial({ color:0x684329, roughness:.52, metalness:.04, clearcoat:.2, map:darkWoodTexture });
    const brass = new THREE.MeshPhysicalMaterial({ color:0xb9863b, roughness:.28, metalness:.88, clearcoat:.7 });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.18,.22,8*boardDepth+.34),walnut);
    plinth.position.set(0,-.11,0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    boardRoot.add(plinth);
    for (let rank=0;rank<8;rank++) {
      for (let file=0;file<8;file++) {
        const tile = new THREE.Mesh(
          new THREE.BoxGeometry(.998,.05,boardDepth-.002),
          (rank+file)%2===0 ? ivory : darkWalnut
        );
        tile.position.set(file-3.5,.025,(rank-3.5)*boardDepth);
        tile.castShadow = true;
        tile.receiveShadow = true;
        boardRoot.add(tile);
      }
    }
    // Fine brass inlay around the board perimeter, inset to avoid clipping on phones.
    const railLong = new THREE.BoxGeometry(7.98,.018,.028);
    const railSide = new THREE.BoxGeometry(.028,.018,8*boardDepth-.04);
    for (const z of [-4*boardDepth+.025,4*boardDepth-.025]) {
      const rail = new THREE.Mesh(railLong,brass);
      rail.position.set(0,.052,z);
      boardRoot.add(rail);
    }
    for (const x of [-3.99,3.99]) {
      const rail = new THREE.Mesh(railSide,brass);
      rail.position.set(x,.052,0);
      boardRoot.add(rail);
    }
    scene.add(boardRoot);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(12,12),new THREE.ShadowMaterial({opacity:.34}));
    ground.rotation.x=-Math.PI/2;
    ground.position.y=-.26;
    ground.receiveShadow=true;
    scene.add(ground);

    const resize = () => {
      const rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      renderer.setSize(rect.width,rect.height,false);
      const aspect=rect.width/rect.height;
      camera.left=-4.05*aspect;
      camera.right=4.05*aspect;
      camera.top=4.05;
      camera.bottom=-4.05;
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    bundle.current = { renderer, scene, camera, models:[], resizeObserver:observer, resize };
    root.parentElement?.classList.add("webgl-ready");
    resize();

    const onContextLost = (event: Event) => {
      event.preventDefault();
      // Keep the accessible HTML board active while the GPU context is unavailable.
      root.parentElement?.classList.remove("webgl-ready");
    };
    const onContextRestored = () => {
      // Three.js restores renderer resources; redraw and reveal the 3D layer only afterwards.
      resize();
      root.parentElement?.classList.add("webgl-ready");
    };
    renderer.domElement.addEventListener("webglcontextlost",onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored",onContextRestored);

    return () => {
      renderer.domElement.removeEventListener("webglcontextlost",onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored",onContextRestored);
      observer.disconnect();
      bundle.current?.models.forEach((model) => {
        scene.remove(model);
        disposeObject(model);
      });
      bundle.current = null;
      disposeObject(scene);
      environmentMap.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      root.parentElement?.classList.remove("webgl-ready");
    };
  }, []);

  // Replace only the chessmen on a position update; keep camera, lights, environment and renderer alive.
  useEffect(() => {
    const active = bundle.current;
    if (!active) return;
    active.models.forEach((model) => {
      active.scene.remove(model);
      disposeObject(model);
    });
    active.models = [];
    const rowProjection = Math.sin(Math.PI/3);
    for (const piece of pieces) {
      if (!/^[a-h][1-8]$/.test(piece.square)) continue;
      const file = piece.square.charCodeAt(0)-97;
      const rank = Number(piece.square[1])-1;
      const col = flipped ? 7-file : file;
      const row = flipped ? rank : 7-rank;
      const model = makePiece(piece);
      model.position.set(col-3.5,.025,(row-3.5)/rowProjection);
      const scale = piece.type==="k" || piece.type==="q" ? .91 : .86;
      model.scale.set(scale,scale*1.12,scale);
      active.scene.add(model);
      active.models.push(model);
    }
    active.renderer.render(active.scene,active.camera);
  // pieceKey contains every render-relevant piece field and board orientation.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pieceKey]);

  return <div className="gold-webgl-layer" ref={host} aria-hidden="true" />;
}
