import * as T from './vendor/three-login.js';

export function mountCalendar(host, gsap) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!context) return null;
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true });
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-5, 5, 2, -2, .1, 40);
  camera.position.z = 12;
  const light = new T.DirectionalLight(0xfff7ed, 2.2);
  light.position.set(-3, 6, 8);
  scene.add(new T.HemisphereLight(0xffffff, 0xbad7ff, 1.95), light);
  const calendar = new T.Group();
  const ticket = new T.Group();
  const path = new T.Group();
  scene.add(calendar, ticket, path);
  const gold = 0xffb933, navy = 0x173b79, blue = 0x2164d6, mint = 0x26cfbc;
  const materials = new Map();
  function piece(parent, geometry, color, x, y, z) {
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({
      color, roughness: .42, metalness: color === gold ? .28 : .04
    }));
    const mesh = new T.Mesh(geometry, materials.get(color));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  function box(parent, color, w, h, depth, x, y, z, radius = .05) {
    return piece(parent, new T.RoundedBoxGeometry(w, h, depth, 2, radius), color, x, y, z);
  }
  box(calendar, navy, 2.85, 2.72, .36, 0, 0, -.17, .17);
  box(calendar, 0xf5faff, 2.78, 2.58, .26, 0, -.04, .06, .13);
  box(calendar, blue, 2.82, .69, .32, 0, .95, .12, .13);
  for (const x of [-.84,.84]) {
    piece(calendar, new T.TorusGeometry(.24,.065,10,30), gold, x, 1.23, .18).rotation.y = 1.2;
  }
  for (let i=0; i<12; i++) {
    box(calendar, i===6 ? mint : 0xadc5df, .39,.35,.095, (i%4-1.5)*.58, .22-Math.floor(i/4)*.51,.22);
  }
  box(ticket, 0xf8fbff, 2.25, 1.85, .24, 0, 0, 0, .12);
  box(ticket, mint, 1.8,.31,.07,0,.55,.13);
  piece(ticket, new T.CircleGeometry(.29,32), blue,-.59,-.2,.14);
  box(ticket,0xffffff,.045,.19,.03,-.59,-.12,.16);
  box(ticket,0xffffff,.16,.045,.03,-.53,-.21,.16);
  box(ticket,navy,.94,.12,.05,.36,-.08,.14);
  box(ticket,0x97b1d5,.7,.1,.05,.24,-.4,.14);
  for(let i=0;i<12;i++) piece(path,new T.CircleGeometry(.036,8),gold,0,0,0);

  const points = [];
  for (let i=0;i<80;i++) points.push(Math.random()*14-7,Math.random()*6-3,Math.random()*2-2.5);
  const dust = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points,3)),
    new T.PointsMaterial({color:0xffdb87, size:2, transparent:true, opacity:.6}));
  scene.add(dust);
  let extent = 5, active = true, last = 0, tween;
  const state = { progress: 0, tilt: 0 };
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    renderer.setSize(w,h,false);
    extent = Math.max(4.35,2.1*w/h);
    camera.left = -extent;
    camera.right = extent;
    camera.top = extent*h/w;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
  }
  function draw(time) {
    if (!active || document.hidden || time-last < 1/30) return;
    last = time;
    const p = state.progress, arc = Math.sin(p*Math.PI), spread = Math.min(3,extent*.56);
    const float = .085*Math.sin(time*2);
    calendar.position.set(spread*(1-p), -float,0);
    calendar.rotation.set(.14, -.32*(1-p)+state.tilt, -.09*(1-p));
    ticket.position.set(-spread*(1-p),float+.82*arc,1);
    ticket.rotation.set(.12,.26+arc*.55,.13-arc*.45);
    ticket.scale.setScalar(1-p*.86);
    ticket.visible = p < .96;
    path.visible = p < .75;
    path.children.forEach((dot,i) => {
      const t = i/11;
      dot.position.set((t-.5)*(spread*2-2.7),Math.sin(t*Math.PI)*.38,0);
      dot.scale.setScalar(.85+.4*Math.sin(time*5-i));
    });
    dust.rotation.z = Math.sin(time*.25)*.12;
    renderer.render(scene,camera);
  }
  function phase(name) {
    tween?.kill();
    tween = gsap.to(state, {
      progress: name==='idle'||name==='error' ? 0 : 1,
      duration: name==='holding' ? 1.6 : .26, ease:'power2.inOut'
    });
  }
  function tilt(event) {
    if (event.pointerType !== 'mouse') return;
    const rect = host.getBoundingClientRect();
    state.tilt = ((event.clientX-rect.left)/rect.width-.5)*.4;
  }
  function reset() { state.tilt = 0; }
  function fallback() { host.classList.remove('has-depth'); active = false; }
  canvas.addEventListener('webglcontextlost', fallback);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  draw(performance.now()/1000);
  last = 0;
  host.prepend(canvas);
  host.classList.add('has-depth');
  host.addEventListener('pointermove',tilt);
  host.addEventListener('pointerleave',reset);
  gsap.ticker.add(draw);
  return { phase, dispose() {
    fallback();
    observer.disconnect();
    gsap.ticker.remove(draw);
    tween?.kill();
    host.removeEventListener('pointermove',tilt);
    host.removeEventListener('pointerleave',reset);
    canvas.removeEventListener('webglcontextlost',fallback);
    scene.traverse(obj => obj.geometry?.dispose());
    materials.forEach(material => material.dispose());
    dust.material.dispose();
    renderer.dispose();
    canvas.remove();
  }};
}
