import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export type GoldPiece = { square: string; type: "k" | "q" | "r" | "b" | "n" | "p"; color: "w" | "b" };
type Props = { pieces: GoldPiece[]; flipped?: boolean };

const profiles: Record<GoldPiece["type"], [number, number][]> = {
  p: [[0.0,0.08],[0.32,0.08],[0.38,0.13],[0.34,0.19],[0.22,0.25],[0.18,0.42],[0.25,0.55],[0.2,0.68],[0.0,0.72]],
  r: [[0,0.08],[0.34,0.08],[0.4,0.14],[0.32,0.2],[0.27,0.68],[0.37,0.72],[0.38,0.84],[0.29,0.84],[0.29,0.96],[0,0.96]],
  b: [[0,0.08],[0.34,0.08],[0.39,0.15],[0.28,0.22],[0.2,0.38],[0.13,0.56],[0.2,0.72],[0.14,0.84],[0,0.9]],
  q: [[0,0.08],[0.35,0.08],[0.4,0.15],[0.28,0.23],[0.22,0.42],[0.34,0.6],[0.25,0.74],[0.32,0.83],[0,0.88]],
  k: [[0,0.08],[0.36,0.08],[0.4,0.15],[0.28,0.22],[0.22,0.42],[0.3,0.62],[0.2,0.8],[0.22,0.9],[0,0.94]],
  n: [[0,0.08],[0.35,0.08],[0.4,0.15],[0.28,0.23],[0.22,0.42],[0.28,0.58],[0.16,0.75],[0,0.8]]
};

function makePiece(piece: GoldPiece) {
  const group = new THREE.Group();
  const light = piece.color === "w";
  const gold = new THREE.MeshPhysicalMaterial({
    color: light ? 0xf3c85d : 0x8b571c,
    metalness: 0.96, roughness: light ? 0.2 : 0.29,
    clearcoat: 0.82, clearcoatRoughness: 0.14, envMapIntensity: 1.45
  });
  const bright = new THREE.MeshPhysicalMaterial({ color: light ? 0xffe9a0 : 0xd49a3e, metalness: 0.99, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.6 });
  const dark = new THREE.MeshPhysicalMaterial({ color: light ? 0x9c681c : 0x4b2d12, metalness: 0.93, roughness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 1.3 });
  const addLathe = (points: [number,number][], material: THREE.Material, y = 0) => {
    const geometry = new THREE.LatheGeometry(points.map(([x,z]) => new THREE.Vector2(x,z)), 48);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  addLathe([[0,.025],[.34,.025],[.4,.055],[.4,.095],[.36,.13],[.31,.15],[.31,.19],[.25,.22],[0,.22]], dark);
  addLathe([[0,.16],[.28,.16],[.31,.2],[.27,.24],[.2,.28],[.16,.32],[0,.34]], bright);
  const body = profiles[piece.type].map(([r,y]) => [r, y + .26] as [number,number]);
  addLathe(body, gold);
  addLathe([[0,.25],[.22,.25],[.25,.28],[.22,.32],[0,.32]], bright);
  if (piece.type === "k") {
    addLathe([[0,1.13],[.1,1.13],[.12,1.17],[.08,1.21],[0,1.21]], bright);
    const cross = new THREE.Group();
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(.075,.36,.075), bright);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(.25,.075,.075), bright);
    bar1.position.y = 1.36; bar2.position.y = 1.39;
    cross.add(bar1,bar2); cross.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
    group.add(cross);
  } else if (piece.type === "q") {
    addLathe([[0,1.08],[.12,1.08],[.15,1.13],[.1,1.17],[0,1.17]], bright);
    for (let i=0;i<5;i++) {
      const a = i * Math.PI * 2 / 5;
      const jewel = new THREE.Mesh(new THREE.SphereGeometry(.075,18,14), bright);
      jewel.position.set(Math.cos(a)*.25,1.12,Math.sin(a)*.25);
      jewel.castShadow = true; group.add(jewel);
    }
  } else if (piece.type === "r") {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(.31,.31,.12,4), bright);
    crown.position.y = 1.2; crown.rotation.y = Math.PI/4; crown.castShadow = true; group.add(crown);
    for (let i=0;i<4;i++) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(.13,.17,.13), gold);
      const a=i*Math.PI/2; merlon.position.set(Math.cos(a)*.2,1.32,Math.sin(a)*.2); merlon.castShadow=true; group.add(merlon);
    }
  } else if (piece.type === "b") {
    const tip = new THREE.Mesh(new THREE.SphereGeometry(.075,20,16), bright);
    tip.position.y=1.19; tip.castShadow=true; group.add(tip);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(.035,.52,.055), dark);
    slit.position.set(.015,.83,.13); slit.rotation.z=-.28; group.add(slit);
  } else if (piece.type === "n") {
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(.16,.45,6,12), gold);
    neck.position.set(0,.83,0); neck.rotation.z=-.38; neck.castShadow=true; group.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.22,24,18), bright);
    head.scale.set(.8,1.2,1.25); head.position.set(.02,1.17,.03); head.castShadow=true; group.add(head);
    const muzzle = new THREE.Mesh(new THREE.ConeGeometry(.105,.34,5), gold);
    muzzle.position.set(.02,1.23,.25); muzzle.rotation.x=Math.PI/2; muzzle.rotation.z=Math.PI; muzzle.castShadow=true; group.add(muzzle);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(.09,.25,5), bright);
    ear.position.set(-.12,1.42,-.02); ear.rotation.z=-.25; ear.castShadow=true; group.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.035,12,10), dark);
    eye.position.set(.13,1.25,.19); group.add(eye);
  } else {
    const head = new THREE.Mesh(new THREE.SphereGeometry(.19,24,18), bright);
    head.position.y=1.06; head.castShadow=true; group.add(head);
  }
  return group;
}

export default function GoldChessScene({ pieces, flipped = false }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const pieceKey = pieces.map(p => p.square + p.type + p.color).join("|") + (flipped ? "b" : "w");
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = "gold-webgl-canvas";
    root.appendChild(renderer.domElement);
    root.parentElement?.classList.add("webgl-ready");
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-4.15,4.15,4.15,-4.15,.1,40);
    // 60-degree elevated orthographic view: the board stays aligned to the square grid
    // while the side faces and cast shadows reveal the actual 3D volume.
    const elevation = Math.PI / 3;
    const rowProjection = Math.sin(elevation);
    camera.position.set(0, 10, 10 / Math.tan(elevation));
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    const room = new RoomEnvironment();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environmentMap = pmrem.fromScene(room, 0.04).texture;
    scene.environment = environmentMap;
    pmrem.dispose();
    scene.add(new THREE.HemisphereLight(0xffe7b0,0x26180c,1.55));
    const key = new THREE.DirectionalLight(0xffe0a0,3.2);
    key.position.set(-4,9,6); key.castShadow=true;
    key.shadow.mapSize.set(1024,1024);
    key.shadow.camera.left=-5; key.shadow.camera.right=5; key.shadow.camera.top=5; key.shadow.camera.bottom=-5;
    key.shadow.bias=-0.0003; scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff,1.65); fill.position.set(5,7,4); scene.add(fill);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(9.6,9.6),new THREE.ShadowMaterial({opacity:.3}));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.012;
    ground.receiveShadow = true;
    scene.add(ground);
    const models: THREE.Group[] = [];
    for (const piece of pieces) {
      const file = piece.square.charCodeAt(0)-97;
      const rank = Number(piece.square[1])-1;
      const col = flipped ? 7-file : file;
      const row = flipped ? rank : 7-rank;
      const model = makePiece(piece);
      model.position.set(col - 3.5, 0.025, (row - 3.5) / rowProjection);
      const scale = piece.type === "k" || piece.type === "q" ? .91 : .86;
      model.scale.set(scale, scale * 1.12, scale);
      scene.add(model); models.push(model);
    }
    const resize = () => {
      const rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      renderer.setSize(rect.width,rect.height,false);
      const aspect=rect.width/rect.height;
      camera.left=-4.05*aspect; camera.right=4.05*aspect;
      camera.top=4.05; camera.bottom=-4.05; camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(root); resize();
    return () => {
      observer.disconnect();
      models.forEach(m=>{ scene.remove(m); m.traverse(o=>{const mesh=o as THREE.Mesh;if(mesh.geometry)mesh.geometry.dispose(); if(Array.isArray(mesh.material))mesh.material.forEach(x=>x.dispose()); else if(mesh.material)mesh.material.dispose();}); });
      scene.traverse(o=>{const mesh=o as THREE.Mesh;if(mesh.geometry)mesh.geometry.dispose();});
      environmentMap.dispose();
      renderer.dispose(); renderer.domElement.remove();
      root.parentElement?.classList.remove("webgl-ready");
    };
  }, [pieceKey]);
  return <div className="gold-webgl-layer" ref={host} aria-hidden="true" />;
}
