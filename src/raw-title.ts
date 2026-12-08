import * as THREE from 'three';
import { sitePath } from './site-path';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';

/** Real bevelled letter meshes, with a readable HTML fallback. */
export function installRawTitle(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>('.raw-title-canvas')!;
  let disposed = false, frame = 0, visible = true, renderer: THREE.WebGLRenderer | undefined;
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const cleanups: Array<() => void> = [];
  let resizeObserver: ResizeObserver | undefined, observer: IntersectionObserver | undefined;
  const textures: THREE.Texture[] = [];
  // Deterministic ink wear: long broken print lines and small chips, like the hoodie.
  const ink = document.createElement('canvas'); ink.width = ink.height = 512;
  const ctx = ink.getContext('2d')!; ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,512,512);
  let seed = 913;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for(let i=0;i<700;i++) { ctx.fillStyle = random()>.6 ? '#171514' : '#bbb7ad'; ctx.fillRect(random()*512,random()*512,random()*8+1,random()*4+1); }
  ctx.strokeStyle='#25211e'; ctx.lineWidth=4.5;
  for(let y=55;y<512;y+=90) { ctx.beginPath();ctx.moveTo(0,y);for(let x=0;x<=512;x+=20) ctx.lineTo(x,y+random()*12);ctx.stroke(); }
  const texture = new THREE.CanvasTexture(ink);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.colorSpace=THREE.SRGBColorSpace;textures.push(texture);
  // A complete Canadian flag is mapped across each word; the print moves with each letter.
  const flagCanvas = document.createElement('canvas'); flagCanvas.width=1024; flagCanvas.height=512;
  const flagContext=flagCanvas.getContext('2d')!;
  flagContext.fillStyle='#f4eee3';flagContext.fillRect(0,0,1024,512);
  flagContext.fillStyle='#d71920';flagContext.fillRect(0,0,256,512);flagContext.fillRect(768,0,256,512);
  flagContext.save();flagContext.translate(512,245);flagContext.scale(1.65,1.65);
  const leaf=[ [0,-112],[20,-73],[34,-84],[28,-27],[57,-50],[63,-30],[94,-37],[85,-7],[101,1],[47,48],[55,70],[7,63],[7,101],[-7,101],[-7,63],[-55,70],[-47,48],[-101,1],[-85,-7],[-94,-37],[-63,-30],[-57,-50],[-28,-27],[-34,-84],[-20,-73] ];
  flagContext.beginPath();leaf.forEach(([x,y],i)=>i ? flagContext.lineTo(x,y):flagContext.moveTo(x,y));flagContext.closePath();flagContext.fill();flagContext.restore();
  const flagTexture=new THREE.CanvasTexture(flagCanvas);flagTexture.colorSpace=THREE.SRGBColorSpace;textures.push(flagTexture);
  const flagMix={value:0};
  function flagFace(material: THREE.MeshStandardMaterial) {
    material.onBeforeCompile=shader=>{
      shader.uniforms.rawFlag={value:flagTexture};shader.uniforms.rawFlagMix=flagMix;
      shader.vertexShader='attribute vec2 flagUv; varying vec2 vFlagUv;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFlagUv=flagUv;');
      shader.fragmentShader='uniform sampler2D rawFlag; uniform float rawFlagMix; varying vec2 vFlagUv;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        vec3 flagPrint=texture2D(rawFlag,vFlagUv).rgb;
        vec3 inkWear=texture2D(map,vMapUv).rgb;
        diffuseColor.rgb=mix(diffuseColor.rgb,flagPrint*inkWear,rawFlagMix);`);
    };
    material.customProgramCacheKey=()=> 'raw-canadian-flag-v1';
  }
  new FontLoader().loadAsync(sitePath('fonts/raw-title-bold.typeface.json')).then(font => {
    if (disposed) return;
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-2, 2, 1.4, -1.4, .1, 30);
    camera.position.z = 8;
    const sculpture = new THREE.Group(); scene.add(sculpture);
    const ivory = new THREE.MeshStandardMaterial({ color: '#e8e1d1', map:texture, metalness: .15, roughness: .7 });
    const red = new THREE.MeshStandardMaterial({ color: '#e52e1e', map:texture, metalness: .15, roughness: .65, emissive: '#94190a', emissiveIntensity: .18 });
    flagFace(ivory); flagFace(red);
    const side = new THREE.MeshStandardMaterial({ color: '#8a2015', metalness: .55, roughness: .4 });
    materials.push(ivory, red, side);
    scene.add(new THREE.AmbientLight('#fff4df', 1.7));
    const key = new THREE.DirectionalLight('#ffffff', 3.5); key.position.set(-3, 5, 7); scene.add(key);
    const rim = new THREE.PointLight('#ff321e', 28, 15); rim.position.set(4, 1, 3); scene.add(rim);
    const fill = new THREE.DirectionalLight('#8395ba', 1.8); fill.position.set(-4, -2, 2); scene.add(fill);
    const letters: Array<{ mesh: THREE.Mesh; x: number; y: number; index: number }> = [];
    for (const [row, word] of ['RAW', 'MINDS'].entries()) {
      let cursor = 0;
      const rowLetters: typeof letters = [];
      for (const character of word) {
        const geometry = new TextGeometry(character, { font, size: 1, depth: .58, curveSegments: 6, bevelEnabled: true, bevelThickness: .035, bevelSize: .027, bevelSegments: 3 });
        geometry.computeBoundingBox();
        const width = geometry.boundingBox!.max.x - geometry.boundingBox!.min.x;
        geometry.translate(-geometry.boundingBox!.min.x - width / 2, -.5, -.29);
        const mesh = new THREE.Mesh(geometry, [row ? red : ivory, side]);
        mesh.scale.x = .78;
        const x = cursor + width * .39, y = row ? -.57 : .57;
        mesh.position.set(x,y,0); sculpture.add(mesh); geometries.push(geometry);
        const letter={mesh,x,y,index:letters.length};letters.push(letter);rowLetters.push(letter); cursor += width * .78 + .04;
      }
      const rowWidth=cursor-.04;
      for(const {mesh,x} of rowLetters) {
        const position=mesh.geometry.getAttribute('position');const uv=new Float32Array(position.count*2);
        for(let i=0;i<position.count;i++) { uv[i*2]=(position.getX(i)*.78+x)/rowWidth;uv[i*2+1]=(position.getY(i)+.5)/1.05; }
        mesh.geometry.setAttribute('flagUv',new THREE.BufferAttribute(uv,2));
      }
    }
    const bounds = new THREE.Box3().setFromObject(sculpture);
    const center = bounds.getCenter(new THREE.Vector3());
    letters.forEach(letter => { letter.x -= center.x; letter.y -= center.y; letter.mesh.position.set(letter.x,letter.y,0); });
    const size = bounds.getSize(new THREE.Vector3());
    const resize = () => {
      const rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height || !renderer) return;
      renderer.setSize(rect.width, rect.height, false);
      const aspect = rect.width / rect.height;
      const halfHeight = Math.max(size.y * .68, size.x * .68 / aspect);
      camera.left = -halfHeight * aspect; camera.right = halfHeight * aspect;
      camera.top = halfHeight; camera.bottom = -halfHeight; camera.updateProjectionMatrix();
      schedule();
    };
    let pointerX = 0, pointerY = 0, hover = 0, targetHover = 0, smoothX = 0, smoothY = 0, lastDraw = performance.now();
    const started = performance.now();
    const stage = root.closest('.stage,.rm-cinema-stage') as HTMLElement;
    const move = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const rect = root.getBoundingClientRect();
      pointerX = Math.max(-1,Math.min(1,(event.clientX - rect.left) / rect.width * 2 - 1));
      pointerY = Math.max(-1,Math.min(1,(event.clientY - rect.top) / rect.height * 2 - 1));
      targetHover = event.clientX>=rect.left && event.clientX<=rect.right && event.clientY>=rect.top && event.clientY<=rect.bottom ? 1 : 0;
      schedule();
    };
    const leave = () => { pointerX = pointerY = targetHover = 0; schedule(); };
    function schedule() { if (!frame && !disposed && visible && !document.hidden) frame = requestAnimationFrame(draw); }
    function draw(now: number) {
      frame = 0;
      if (disposed || !renderer) return;
      const reduced = false;
      const dt = Math.min(.05,(now-lastDraw)/1000);lastDraw=now;
      const ease=1-Math.exp(-dt*9);
      smoothX+=(pointerX-smoothX)*ease;smoothY+=(pointerY-smoothY)*ease;hover+=(targetHover-hover)*ease;
      const copyOpacity = Number(root.parentElement?.style.opacity || root.closest('.rm-cinema')?.getAttribute('data-title-opacity') || 1);
      if (copyOpacity < .01) return;
      const t = (now - started) / 1000;
      sculpture.rotation.y = smoothX * .38 * hover;
      sculpture.rotation.x = -smoothY * .3 * hover;
      rim.position.x = 3 + smoothX * 4;
      flagMix.value=hover;
      red.emissiveIntensity=.08*(1-hover);
      letters.forEach(({mesh,x,y,index}) => {
        const entry = reduced ? 1 : Math.min(1, Math.max(0, (t - index * .045) / .85));
        const settle = 1 - Math.pow(1 - entry, 3);
        const proximity = Math.exp(-Math.pow((x / (size.x*.5) - smoothX)*1.7,2));
        mesh.position.set(x + hover * (x*.22), y*(1+hover*.16) + (1-settle)*.25 + hover*Math.sin(t*2-index*.65)*.065, (1-settle)*-.6 + hover*proximity*.62 + Math.sin(t*1.15-index*.5)*.016);
        mesh.rotation.x = (1-settle)*.3 - hover*smoothY*.16;
        mesh.rotation.y = hover*(smoothX*.13+Math.sin(t*1.5-index*.5)*.15);
      });
      renderer.render(scene,camera);
      root.classList.add('raw-title-ready');
      if (!reduced) schedule();
    }
    resizeObserver = new ResizeObserver(resize); resizeObserver.observe(root);
    observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; if (visible) schedule(); }); observer.observe(root);
    stage.addEventListener('pointermove',move,{passive:true}); stage.addEventListener('pointerleave',leave);
    window.addEventListener('scroll',schedule,{passive:true}); document.addEventListener('visibilitychange',schedule);
    const preference = new MutationObserver(schedule); if(root.parentElement) preference.observe(root.parentElement,{attributes:true,attributeFilter:['style']}); const cinema=root.closest('.rm-cinema');if(cinema) preference.observe(cinema,{attributes:true,attributeFilter:['data-title-opacity']});
    const lost = (event: Event) => { event.preventDefault(); root.classList.remove('raw-title-ready'); };
    canvas.addEventListener('webglcontextlost',lost);
    cleanups.push(() => { stage.removeEventListener('pointermove',move);stage.removeEventListener('pointerleave',leave);window.removeEventListener('scroll',schedule);document.removeEventListener('visibilitychange',schedule);preference.disconnect();canvas.removeEventListener('webglcontextlost',lost); });
    resize();
  }).catch(error => { if (!disposed) console.warn('3D title unavailable; using text fallback.',error); });
  return () => { disposed=true; cancelAnimationFrame(frame);observer?.disconnect();resizeObserver?.disconnect();cleanups.forEach(fn=>fn());geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());renderer?.dispose();root.classList.remove('raw-title-ready'); };
}
