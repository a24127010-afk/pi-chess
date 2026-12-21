import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

type ShowcaseBundle = { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; groups: THREE.Group[]; observer: ResizeObserver; frame: number };

function metal(color: number, roughness = .2) {
  return new THREE.MeshPhysicalMaterial({ color, metalness: .94, roughness, clearcoat: 1, clearcoatRoughness: .12, envMapIntensity: 1.55 });
}
function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, position: [number,number,number], scale?: [number,number,number]) {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(...position);
  if (scale) item.scale.set(...scale);
  item.castShadow = true;
  item.receiveShadow = true;
  return item;
}
function addBrain(group: THREE.Group) {
  const gold = metal(0xe7b84f,.2), bright = metal(0xffe6a0,.13), deep = metal(0x9a651d,.26);
  const lobe = (x:number,z:number,sx:number,sy:number,sz:number) => group.add(mesh(new THREE.SphereGeometry(1,32,24),gold,[x,.95,z],[sx,sy,sz]));
  lobe(-.28,0,.48,.56,.42); lobe(.28,0,.48,.56,.42);
  // Sculpted neural folds across both hemispheres.
  for (let side of [-1,1]) {
    for (let i=0;i<7;i++) {
      const x=side*(.08+i*.045), z=-.29+(i%4)*.19;
      const curve=new THREE.CatmullRomCurve3([
        new THREE.Vector3(x,.66,z), new THREE.Vector3(x+side*.1,1.02,z-.08),
        new THREE.Vector3(x+side*.06,1.36,z+.02), new THREE.Vector3(x-side*.06,1.27,z+.18)
      ]);
      group.add(mesh(new THREE.TubeGeometry(curve,24,.018,8,false),bright,[0,0,0]));
    }
  }
  const nodes: [number,number,number][] = [[-.52,.92,.28],[-.4,1.3,.1],[-.16,1.42,-.12],[.16,1.42,-.12],[.42,1.25,.12],[.55,.9,.25],[0,.72,.39]];
  nodes.forEach((p,i)=>group.add(mesh(new THREE.SphereGeometry(i%2?.045:.06,16,12),i%2?bright:deep,p)));
  const core=mesh(new THREE.OctahedronGeometry(.2,2),bright,[0,1.03,.42]); group.add(core);
  // Small chess crown motif at the base of the neural sculpture.
  const stem=mesh(new THREE.CylinderGeometry(.1,.16,.22,32),deep,[0,.28,0]); group.add(stem);
  const pawn=mesh(new THREE.SphereGeometry(.12,24,18),bright,[0,.48,0]); pawn.scale.set(.85,1.15,.85); group.add(pawn);
}
function addTrophy(group: THREE.Group) {
  const gold=metal(0xf0c45c,.14), bright=metal(0xffe9a5,.1), shadow=metal(0x875518,.22);
  const cup=new THREE.LatheGeometry([[0,.82],[.28,.82],[.42,.9],[.47,1.08],[.43,1.36],[.34,1.58],[.2,1.72],[0,1.76]].map(([x,y])=>new THREE.Vector2(x,y)),64);
  group.add(mesh(cup,gold,[0,0,0]));
  const rim=mesh(new THREE.TorusGeometry(.44,.045,16,64),bright,[0,1.73,0]); rim.rotation.x=Math.PI/2; group.add(rim);
  for(const side of [-1,1]) {
    const handle=mesh(new THREE.TorusGeometry(.27,.055,16,48,Math.PI),bright,[side*.42,1.35,0]);
    handle.rotation.z=side===1?Math.PI/2:-Math.PI/2; group.add(handle);
    group.add(mesh(new THREE.SphereGeometry(.065,16,12),bright,[side*.42,1.08,0]));
  }
  group.add(mesh(new THREE.CylinderGeometry(.14,.2,.28,48),shadow,[0,.68,0]));
  group.add(mesh(new THREE.CylinderGeometry(.31,.35,.12,48),bright,[0,.49,0]));
  group.add(mesh(new THREE.CylinderGeometry(.42,.48,.18,48),gold,[0,.34,0]));
  group.add(mesh(new THREE.BoxGeometry(.92,.12,.58),shadow,[0,.19,0]));
  group.add(mesh(new THREE.BoxGeometry(1.04,.09,.68),bright,[0,.1,0]));
  // Royal crown crest mounted on the cup: five raised points and a bright central jewel.
  const crownGold=metal(0xffd978,.12), crownShadow=metal(0x875518,.2);
  const crownBase=mesh(new THREE.CylinderGeometry(.25,.29,.12,48),crownShadow,[0,1.02,.43]); group.add(crownBase);
  const crownBand=mesh(new THREE.TorusGeometry(.25,.035,12,48),bright,[0,1.09,.43]); crownBand.rotation.x=Math.PI/2; group.add(crownBand);
  for(let i=0;i<5;i++) {
    const x=(i-2)*.105, y=1.19+(i===2?.16:(i%2===0?.08:0));
    const point=mesh(new THREE.ConeGeometry(.055,.22,5),crownGold,[x,y,.43]); point.rotation.z=(2-i)*-.12; group.add(point);
    group.add(mesh(new THREE.SphereGeometry(.035,12,10),bright,[x,y+.105,.43]));
  }
  group.add(mesh(new THREE.OctahedronGeometry(.075,1),bright,[0,1.28,.47]));
  for(let i=0;i<3;i++) {
    const star=mesh(new THREE.OctahedronGeometry(.035,1),bright,[(i-1)*.34,1.96+(i%2)*.08,.08]);
    group.add(star);
  }
}
function addKing(group: THREE.Group, color: number, x: number, turn: number) {
  const isWhite=color===0xf2f4f7;
  const body=metal(color,.2), edge=metal(isWhite?0xffffff:0x748196,.12), dark=metal(isWhite?0x9aa6b6:0x03070d,.25);
  const lathe=(points:[number,number][],mat:THREE.Material)=>group.add(mesh(new THREE.LatheGeometry(points.map(([r,y])=>new THREE.Vector2(r,y)),48),mat,[x,0,0]));
  lathe([[0,.04],[.32,.04],[.38,.1],[.37,.16],[.28,.2],[.24,.27],[.18,.36],[.14,.54],[.19,.67],[.14,.77],[0,.8]],body);
  lathe([[0,.14],[.31,.14],[.32,.2],[.26,.24],[0,.24]],edge);
  lathe([[0,.73],[.15,.73],[.18,.8],[.13,.88],[0,.9]],edge);
  group.add(mesh(new THREE.BoxGeometry(.07,.3,.07),edge,[x,1.06,0]));
  group.add(mesh(new THREE.BoxGeometry(.24,.065,.07),edge,[x,1.1,0]));
  for(const y of [.13,.25,.78]) { const ring=mesh(new THREE.TorusGeometry(y===.13?.34:y===.25?.25:.16,.014,8,48),edge,[x,y,0]); ring.rotation.x=Math.PI/2; group.add(ring); }
  const base=mesh(new THREE.CylinderGeometry(.42,.44,.07,48),dark,[x,.05,0]); group.add(base);
  group.rotation.y=turn;
}
function addDuel(group: THREE.Group) {
  const gold=metal(0xd7ad61,.22), ivory=metal(0xf0f2f5,.28), graphite=metal(0x101722,.34);
  const board=mesh(new THREE.BoxGeometry(2.25,.12,1.25),graphite,[0,.08,0]); group.add(board);
  const rail=mesh(new THREE.BoxGeometry(2.32,.035,1.32),gold,[0,.15,0]); group.add(rail);
  for(let i=0;i<8;i++) for(let j=0;j<4;j++) {
    const tile=mesh(new THREE.BoxGeometry(.27,.018,.27),(i+j)%2?ivory:graphite,[(i-3.5)*.27,.16,(j-1.5)*.27]);
    tile.material=(tile.material as THREE.Material).clone(); (tile.material as THREE.MeshStandardMaterial).roughness=.35; group.add(tile);
  }
  addKing(group,ivory.color.getHex(),-.63,.16);
  addKing(group,graphite.color.getHex(),.63,Math.PI-.16);
  const halo=mesh(new THREE.TorusGeometry(1.12,.012,8,96),gold,[0,.22,0]); halo.rotation.x=Math.PI/2; group.add(halo);
}
function dispose(group: THREE.Object3D) {
  group.traverse(child=>{ const m=child as THREE.Mesh; if(!m.isMesh)return; m.geometry.dispose(); (Array.isArray(m.material)?m.material:[m.material]).forEach(mat=>mat.dispose()); });
}

export default function PremiumHomeShowcase() {
  const host=useRef<HTMLDivElement>(null);
  const active=useRef<ShowcaseBundle|null>(null);
  useEffect(()=>{
    const root=host.current; if(!root)return;
    const grid=root.parentElement; if(!grid)return;
    const targets=Array.from(grid.querySelectorAll<HTMLElement>("[data-premium-art]"));
    if(targets.length!==3)return;
    let renderer:THREE.WebGLRenderer;
    try { renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:"low-power"}); }
    catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
    renderer.setClearColor(0x000000,0); renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.16;
    renderer.domElement.className="premium-showcase-canvas";
    root.appendChild(renderer.domElement);
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(34,1,.1,40);
    camera.position.set(0,2.2,5.6); camera.lookAt(0,.9,0);
    const room=new RoomEnvironment(); const pmrem=new THREE.PMREMGenerator(renderer);
    scene.environment=pmrem.fromScene(room,.04).texture; pmrem.dispose(); dispose(room);
    scene.add(new THREE.HemisphereLight(0xffe7b8,0x18243a,2));
    const key=new THREE.DirectionalLight(0xffdf9b,3.5); key.position.set(-3,6,5); scene.add(key);
    const fill=new THREE.DirectionalLight(0xc6d8ff,1.2); fill.position.set(4,3,-4); scene.add(fill);
    const rim=new THREE.PointLight(0xffc34d,18,8); rim.position.set(0,2.5,2); scene.add(rim);
    const groups=[new THREE.Group(),new THREE.Group(),new THREE.Group()];
    addBrain(groups[0]); addTrophy(groups[1]); addDuel(groups[2]);
    groups.forEach(g=>{g.visible=false;scene.add(g);});
    grid.classList.add("premium-showcase-ready");
    const resize=()=>{const r=root.getBoundingClientRect(); if(r.width&&r.height)renderer.setSize(r.width,r.height,false);};
    const observer=new ResizeObserver(resize); observer.observe(root); targets.forEach(t=>observer.observe(t)); resize();
    let visible=true; const intersection=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);});
    intersection.observe(grid);
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame=0;
    const draw=()=>{
      if(!active.current)return;
      if(visible&&!document.hidden) {
        const rect=root.getBoundingClientRect();
        renderer.setScissorTest(true); renderer.clear(true,true,true);
        targets.forEach((target,index)=>{
          const t=target.getBoundingClientRect();
          const x=Math.round(t.left-rect.left), y=Math.round(rect.bottom-t.bottom);
          const w=Math.round(t.width), h=Math.round(t.height);
          if(w<=0||h<=0)return;
          groups.forEach((g,i)=>g.visible=i===index);
          groups[index].rotation.y=reduced?0:Math.sin(performance.now()*.00035+index)*.12;
          renderer.setViewport(x,y,w,h); renderer.setScissor(x,y,w,h);
          camera.aspect=t.width/t.height; camera.updateProjectionMatrix();
          camera.position.set(0,index===2?2.05:2.2,index===1?6:5.6); camera.lookAt(0,index===1?.92:.86,0);
          renderer.clearDepth(); renderer.render(scene,camera);
        });
        renderer.setScissorTest(false);
      }
      frame=requestAnimationFrame(draw);
    };
    const bundle:ShowcaseBundle={renderer,scene,camera,groups,observer,frame:0};
    active.current=bundle; draw();
    const onContextLost=(event:Event)=>{event.preventDefault();grid.classList.remove("premium-showcase-ready");};
    const onContextRestored=()=>{grid.classList.add("premium-showcase-ready");resize();};
    renderer.domElement.addEventListener("webglcontextlost",onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored",onContextRestored);
    return ()=>{
      active.current=null; cancelAnimationFrame(frame); observer.disconnect(); intersection.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost",onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored",onContextRestored);
      groups.forEach(g=>{scene.remove(g);dispose(g);});
      scene.environment?.dispose(); scene.traverse(o=>{const m=o as THREE.Mesh;if(m.isMesh){m.geometry.dispose();(Array.isArray(m.material)?m.material:[m.material]).forEach(x=>x.dispose());}});
      renderer.dispose(); renderer.domElement.remove(); grid.classList.remove("premium-showcase-ready");
    };
  },[]);
  return <div className="premium-showcase-host" ref={host} aria-hidden="true"/>;
}
