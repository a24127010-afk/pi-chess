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

function disposeObject(object: THREE.Object3D) {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => material?.dispose());
  });
}

function makePiece(piece: GoldPiece) {
  const group = new THREE.Group();
  const light = piece.color === "w";
  const gold = new THREE.MeshPhysicalMaterial({
    color: light ? 0xf3c85d : 0x8b571c,
    metalness: .96, roughness: light ? .2 : .29,
    clearcoat: .82, clearcoatRoughness: .14, envMapIntensity: 1.45
  });
  const bright = new THREE.MeshPhysicalMaterial({
    color: light ? 0xffe9a0 : 0xd49a3e,
    metalness: .99, roughness: .15, clearcoat: 1,
    clearcoatRoughness: .1, envMapIntensity: 1.6
  });
  const dark = new THREE.MeshPhysicalMaterial({
    color: light ? 0x9c681c : 0x4b2d12,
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
  addLathe(profiles[piece.type].map(([r,y]) => [r, y + .26] as [number, number]));
  addLathe([[0,.25],[.22,.25],[.25,.28],[.22,.32],[0,.32]], bright);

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
    const rowProjection = Math.sin(elevation);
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
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(9.6,9.6),new THREE.ShadowMaterial({opacity:.3}));
    ground.rotation.x=-Math.PI/2;
    ground.position.y=-.012;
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
      root.parentElement?.classList.remove("webgl-ready");
    };
    renderer.domElement.addEventListener("webglcontextlost",onContextLost);

    return () => {
      renderer.domElement.removeEventListener("webglcontextlost",onContextLost);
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
  // pieceKey contains every render-relevant piece field and board orientation.\n  // eslint-disable-next-line react-hooks/exhaustive-deps\n  }, [pieceKey]);

  return <div className="gold-webgl-layer" ref={host} aria-hidden="true" />;
}
