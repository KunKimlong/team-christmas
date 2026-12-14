const ANIMATION = /*__ANIMATION_DATA__*/;

// ---------- Lottie: reindeer on the run ----------
const anim = lottie.loadAnimation({
  container: document.getElementById('lottie'),
  renderer: 'svg', loop: true, autoplay: false,
  animationData: ANIMATION
});

// ---------- Sound ----------
function bells(duration = 5) {
  // Sleigh-bell jingle made with Web Audio (no audio file needed)
  const ctx = audioCtx, now = ctx.currentTime;
  for (let t = 0; t < duration; t += 0.125 + Math.random() * 0.05) {
    [2600, 3400, 4100].forEach(freq => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq * (0.97 + Math.random() * 0.06);
      g.gain.setValueAtTime(0, now + t);
      g.gain.linearRampToValueAtTime(0.035, now + t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start(now + t); o.stop(now + t + 0.3);
    });
  }
}
const HO_AUDIO = new Audio('__HOHOHO_SRC__'); HO_AUDIO.preload = 'auto';
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

// Fallback when there is no recording: the browser says it. Resolves true if it spoke.
function speakHoHoHo() {
  if (!('speechSynthesis' in window)) return Promise.resolve(false);
  return new Promise(done => {
    const say = new SpeechSynthesisUtterance('Ho! Ho! Ho! Merry Christmas!');
    say.pitch = 0.1; say.rate = 0.75; say.volume = 1;
    const voices = speechSynthesis.getVoices();
    const male = voices.find(v => /en/i.test(v.lang) && /(male|david|daniel|george|guy|fred|alex)/i.test(v.name));
    if (male) say.voice = male;
    say.onstart = () => done(true);
    say.onerror = () => done(false);              // blocked: try again on the next click/tap
    setTimeout(() => done(true), 2000);           // some browsers never report: count it as played
    speechSynthesis.cancel();
    speechSynthesis.speak(say);
  });
}
if ('speechSynthesis' in window) speechSynthesis.getVoices(); // preload voices

// "Ho Ho Ho": the real recording (embedded by build.js). Resolves true if it plays,
// false if the browser blocked it (no click/tap yet).
function hoHoHo() {
  HO_AUDIO.currentTime = 0;
  return HO_AUDIO.play().then(() => true,
    err => err.name === 'NotAllowedError' ? false : speakHoHoHo());   // no usable recording: speak
}

// ---------- Sound, kept apart from the animation ----------
// Each run of the card (page open, every Replay) owes one sound: bells + "Ho Ho Ho".
// trySound() is the only place that plays it, so it can never play twice in one run.
// Browsers may block sound until the viewer clicks, taps or presses a key:
// then the sound stays owed and the next interaction plays it.
let soundOwed = false, soundTrying = false, runStart = 0;
async function trySound() {
  if (!soundOwed || soundTrying) return;
  soundTrying = true;
  audioCtx.resume().catch(() => {});              // only allowed after an interaction
  const played = await hoHoHo();
  soundTrying = false;
  if (!played) return;                            // still owed
  soundOwed = false;
  await Promise.race([audioCtx.resume(), wait(300)]).catch(() => {});
  const late = performance.now() - runStart > 1500;
  if (audioCtx.state === 'running') bells(late ? 2 : 4.6);
}
function newRunSound() {
  HO_AUDIO.pause();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  soundOwed = true; runStart = performance.now();
  trySound();
}
// First click/tap/key unlocks the sound. The Replay button is left out: it starts its own run.
function unlockSound(e) {
  if (e.target instanceof Element && e.target.closest('#replay')) return;
  trySound();
}
addEventListener('pointerdown', unlockSound);
addEventListener('keydown', unlockSound);

// ---------- Sequence ----------
const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));

async function play() {
  newRunSound();   // sound for this run: plays now if allowed, else on the next click/tap/key
  // reset
  ['sky'].forEach(id => $(id).classList.remove('hidden'));
  $('message').classList.remove('show');
  $('stage').classList.remove('on', 'enter');
  document.querySelectorAll('.bauble').forEach(b => b.classList.remove('swing'));
  $('replay').classList.remove('show');
  const runner = $('runner'), ho = $('hohoho');
  runner.classList.remove('run'); $('trail').classList.remove('run'); ho.classList.remove('pop'); $('merry').classList.remove('show');
  void runner.offsetWidth; // restart CSS animations

  // 1) Reindeer runs left -> right with "Ho Ho Ho"
  anim.goToAndPlay(0, true);
  runner.classList.add('run'); $('trail').classList.add('run');
  await wait(250);
  ho.classList.add('pop');
  await wait(350);
  $('merry').classList.add('show');   // "Merry Christmas" writes itself in
  await wait(4000);
  anim.pause();

  // 2) Sky fades out, thank-you message stays on screen
  $('sky').classList.add('hidden');
  $('stage').classList.add('enter');   // the scene gently settles into place
  await wait(250);
  $('message').classList.add('show');
  $('stage').classList.add('on');
  await wait(2600);
  $('replay').classList.add('show');
}

// The animation starts by itself when the page opens; the sound follows the rules above.
$('replay').addEventListener('click', play);
// Start only when Santa's picture frames and the fonts are ready (never wait more than 3 s),
// otherwise the sleigh flies across invisible while its images are still loading.
function whenReady() {
  const imgs = new Promise(r => {
    const pre = anim.imagePreloader;
    if (pre && pre.totalImages && pre.loadedAssets >= pre.totalImages) return r();
    anim.addEventListener('loaded_images', r);
  });
  const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
  return Promise.race([Promise.all([imgs, fonts]), wait(3000)]);
}
addEventListener('load', () => whenReady().then(play));

// ---------- Decorations ----------
// ---------- Trees, gifts, hanging baubles ----------
const TREE_SVG = `<svg viewBox="0 0 200 300" aria-hidden="true">
  <defs>
    <linearGradient id="tg" x1="0" x2="1"><stop offset="0" stop-color="#2f9a5c"/><stop offset=".55" stop-color="#1d7a45"/><stop offset="1" stop-color="#0f4f2b"/></linearGradient>
    <radialGradient id="sg"><stop offset="0" stop-color="#fff6c8"/><stop offset=".5" stop-color="#ffd34d" stop-opacity=".6"/><stop offset="1" stop-color="#ffd34d" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="100" cy="292" rx="80" ry="8" fill="rgba(0,0,0,.18)"/>
  <rect x="88" y="250" width="24" height="42" rx="3" fill="#6b4226"/>
  <polygon points="100,128 8,262 192,262" fill="url(#tg)"/>
  <path d="M8 262 Q30 254 52 262 Q76 252 100 262 Q124 252 148 262 Q170 254 192 262" fill="#fff" opacity=".9"/>
  <polygon points="100,72 24,190 176,190" fill="url(#tg)"/>
  <path d="M24 190 Q44 183 62 190 Q82 181 100 190 Q118 181 138 190 Q156 183 176 190" fill="#fff" opacity=".9"/>
  <polygon points="100,26 42,122 158,122" fill="url(#tg)"/>
  <path d="M42 122 Q58 115 72 122 Q86 114 100 122 Q114 114 128 122 Q142 115 158 122" fill="#fff" opacity=".9"/>
  <path d="M60 98 Q100 116 142 92 M44 166 Q100 190 160 160 M28 236 Q100 262 176 228" stroke="#f5c96a" stroke-width="3" fill="none" stroke-dasharray="1 7" stroke-linecap="round"/>
  <g>
    <circle class="twk" cx="78" cy="104" r="6" fill="#e0233a"/>
    <circle class="twk" cx="124" cy="100" r="6" fill="#ffd34d" style="animation-delay:.4s"/>
    <circle class="twk" cx="62" cy="170" r="7" fill="#4dc3ff" style="animation-delay:.8s"/>
    <circle class="twk" cx="104" cy="176" r="7" fill="#e0233a" style="animation-delay:.2s"/>
    <circle class="twk" cx="146" cy="164" r="7" fill="#ffd34d" style="animation-delay:1s"/>
    <circle class="twk" cx="46" cy="238" r="8" fill="#ffd34d" style="animation-delay:.6s"/>
    <circle class="twk" cx="90" cy="248" r="8" fill="#4dc3ff" style="animation-delay:1.2s"/>
    <circle class="twk" cx="134" cy="246" r="8" fill="#e0233a" style="animation-delay:.3s"/>
    <circle class="twk" cx="166" cy="230" r="7" fill="#b06cff" style="animation-delay:.9s"/>
  </g>
  <circle cx="100" cy="24" r="30" fill="url(#sg)"/>
  <polygon class="star" points="100,4 106,18 121,19 109,28 113,43 100,35 87,43 91,28 79,19 94,18" fill="#ffd34d" stroke="#e0a93a" stroke-width="1.5"/>
</svg>`;
const gift = (x, w, h, box, ribbon) => `<g class="box" role="button" tabindex="0" aria-label="Open this gift">
  <rect x="${x}" y="${100 - h}" width="${w}" height="${h}" rx="3" fill="${box}"/>
  <rect x="${x}" y="${100 - h}" width="${w}" height="${h}" rx="3" fill="url(#gs)"/>
  <rect x="${x + w / 2 - 5}" y="${100 - h}" width="10" height="${h}" fill="${ribbon}"/>
  <g class="lid">
    <rect x="${x - 3}" y="${100 - h}" width="${w + 6}" height="12" rx="2" fill="${box}" stroke="rgba(0,0,0,.12)"/>
    <rect x="${x + w / 2 - 5}" y="${100 - h}" width="10" height="12" fill="${ribbon}"/>
    <path d="M${x + w / 2} ${100 - h} c-18 -16 -26 2 0 0 c18 -16 26 2 0 0" fill="none" stroke="${ribbon}" stroke-width="6" stroke-linecap="round"/>
  </g></g>`;
const GIFTS_SVG = (a, b, c) => `<svg viewBox="0 0 150 100">
  <defs><linearGradient id="gs" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>
  <ellipse cx="75" cy="98" rx="74" ry="5" fill="rgba(0,0,0,.15)"/>${gift(...a)}${gift(...b)}${gift(...c)}</svg>`;
document.querySelectorAll('.tree').forEach(el => el.innerHTML = TREE_SVG);
document.querySelector('.gifts.g1').insertAdjacentHTML('afterbegin', GIFTS_SVG([6, 54, 62, '#c0182a', '#f5c96a'], [62, 44, 42, '#1f6b3f', '#fff'], [102, 42, 54, '#f5c96a', '#c0182a']));
document.querySelector('.gifts.g2').insertAdjacentHTML('afterbegin', GIFTS_SVG([8, 46, 48, '#2b6cb0', '#fff'], [52, 56, 66, '#c0182a', '#1f6b3f'], [106, 38, 36, '#fff', '#c0182a']));
[ // left%, string length (vh), size px, colour, swing secs
  [8, 22, 44, '#e0233a', 3.2], [14, 12, 32, '#ffd34d', 2.6], [20, 30, 38, '#1f8a4c', 3.6],
  [80, 26, 40, '#ffd34d', 3.0], [86, 14, 34, '#e0233a', 2.4], [92, 32, 46, '#2b8fd8', 3.4]
].forEach(([left, len, size, col, sw], i) => {
  const b = document.createElement('div');
  b.className = 'bauble';
  b.style.cssText = `left:${left}%;height:${len}vh;--s:${size}px;--c:${col};--sw:${sw}s;transition-delay:${.3 + i * .12}s`;
  b.innerHTML = '<i></i>';
  b.addEventListener('transitionend', () => b.classList.add('swing'), { once: true });
  $('decor').appendChild(b);
});

// ---------- Gift boxes: click to open the Best Wishes paper ----------
const CONFETTI = ['255,77,77', '255,211,77', '77,220,130', '77,195,255', '255,138,240', '255,255,255'];
function burst(x, y) {
  for (let i = 0; i < 90; i++) {
    const a = -Math.PI / 2 + (Math.random() - .5) * 1.9, v = 4 + Math.random() * 7;
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: .16, decay: .009 + Math.random() * .006, life: 1,
      size: 2.5 + Math.random() * 3, rot: Math.random() * 6, vr: (Math.random() - .5) * .35, col: CONFETTI[i % CONFETTI.length] });
  }
}
const yearAhead = (d => d.getMonth() >= 10 ? d.getFullYear() + 1 : d.getFullYear())(new Date());
document.querySelectorAll('.bw-year').forEach(el => el.textContent = yearAhead);
document.querySelectorAll('.bw-year-num').forEach(el => el.textContent = yearAhead);
// six different wishes, one per box (shuffled each visit, never repeated)
const WISHES = [
  ['❤️', 'Good Health', 'May the new year bring you strength, energy and wellbeing every single day.'],
  ['✨', 'Happiness', 'May your days be filled with laughter and joyful moments with the people you love.'],
  ['🏆', 'Success', 'May every goal you set be reached, and every project end in a well-earned celebration.'],
  ['🌟', 'Prosperity', 'May the year ahead bring growth, abundance and good fortune to you and your family.'],
  ['🕊️', 'Peace', 'May you find calm, balance and peace of mind, whatever the year may bring.'],
  ['🤝', 'Togetherness', 'May we keep growing together as one team, with trust, respect and shared success.'],
].sort(() => Math.random() - .5);
const BOXES = [...document.querySelectorAll('.gifts .box')];
const opened = new Set();
function showWish(g) {
  const i = BOXES.indexOf(g), [icon, name, text] = WISHES[i % WISHES.length];
  opened.add(i);
  $('bwIcon').textContent = icon; $('bwName').textContent = name; $('bwText').textContent = text;
  $('bwNum').textContent = opened.size;
  const all = opened.size === BOXES.length;
  $('bwAll').hidden = !all;
  $('bwDone').textContent = all ? 'Close with a smile ✦' : 'Open another gift ✦';
}
let openedGift = null, opening = false;
async function openGift(g) {
  if (opening || !$('bwModal').hidden) return;
  opening = true; openedGift = g;
  g.classList.remove('open', 'shake'); void g.getBoundingClientRect();
  g.classList.add('shake');
  await wait(430);
  g.classList.add('open');
  g.closest('.gifts').classList.add('opened');           // hides the "Open me!" tag
  const r = g.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height * 0.25;
  const light = document.createElement('div');
  light.className = 'gift-light'; light.style.left = cx + 'px'; light.style.top = cy + 'px';
  document.body.appendChild(light); setTimeout(() => light.remove(), 1000);
  burst(cx, cy);
  await wait(380);
  showWish(g);
  const paper = $('bwPaper');
  paper.classList.remove('closing');
  paper.style.setProperty('--fx', (cx - innerWidth / 2).toFixed(0) + 'px');
  paper.style.setProperty('--fy', (cy - innerHeight / 2).toFixed(0) + 'px');
  // restart the paper + line animations
  paper.querySelectorAll('.bw-in').forEach(el => { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; });
  paper.style.animation = 'none'; void paper.offsetWidth; paper.style.animation = '';
  $('bwModal').hidden = false; $('bwClose').focus();
  opening = false;
}
async function closeGift() {
  if ($('bwModal').hidden) return;
  $('bwPaper').classList.add('closing');
  await wait(330);
  $('bwModal').hidden = true;
  // the lid goes back on, so the box can be opened again
  if (openedGift) { openedGift.classList.remove('open', 'shake'); openedGift.focus(); }
}
BOXES.forEach(g => {
  g.addEventListener('click', () => openGift(g));
  g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openGift(g); } });
});
$('bwClose').addEventListener('click', closeGift);
$('bwDone').addEventListener('click', closeGift);
$('bwModal').addEventListener('click', e => { if (e.target === $('bwModal')) closeGift(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && $('qrModal').hidden) closeGift(); });

// Split "Merry Christmas" into letters so each one can drop in on its own
{
  const t = document.querySelector('#merry .txt');
  t.outerHTML = [...t.textContent].map((ch, i) => `<span style="--i:${i}">${ch}</span>`).join('');
}

// ---------- Donation QR pop-up ----------
if (!$('qrImg').getAttribute('src')) { $('donateBtn').remove(); $('bwDonate').remove(); }   // no QR image added yet: no buttons
else {
  let opener = null;
  const open = e => { opener = e.currentTarget; $('qrModal').hidden = false; $('qrClose').focus(); };
  const close = () => { $('qrModal').hidden = true; if (opener) opener.focus(); };
  $('donateBtn').addEventListener('click', open);
  $('bwDonateBtn').addEventListener('click', open);
  $('qrClose').addEventListener('click', close);
  $('qrModal').addEventListener('click', e => { if (e.target === $('qrModal')) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('qrModal').hidden) close(); });
}

// Show a placeholder figure until a real photo is added
if (!$('photo').getAttribute('src')) {
  $('pic').innerHTML = '<svg class="placeholder" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="36" r="20" fill="currentColor"/><path d="M12 96 C14 70 30 60 50 60 C70 60 86 70 88 96 Z" fill="currentColor"/></svg><span>Photo</span>';
}
// ---------- Garland: a sagging wire with glowing bulbs ----------
const BULB_COLOURS = ['#ff4d4d', '#ffd34d', '#4dff88', '#4dc3ff', '#ff8af0'];
function buildLights() {
  const box = $('lights'), w = innerWidth, swags = Math.max(3, Math.round(w / 320)), sag = 38, top = 6;
  const seg = w / swags;
  let d = `M0 ${top}`, html = '';
  for (let s = 0; s < swags; s++) d += ` Q${seg * s + seg / 2} ${top + sag * 2} ${seg * (s + 1)} ${top}`;
  let n = 0;
  for (let s = 0; s < swags; s++) {
    for (let k = 1; k <= 5; k++) {
      const t = k / 6, x = seg * s + seg * t;
      const y = top + 2 * t * (1 - t) * sag * 2;           // point on the curve
      const slope = (1 - 2 * t) * sag * 4 / seg;            // tilt bulbs with the wire
      const col = BULB_COLOURS[n % BULB_COLOURS.length];
      html += `<i class="bulb" style="left:${x}px;top:${y + 3}px;--c:${col};--r:${(Math.atan(slope) * 57).toFixed(1)}deg;--dl:${(n * 0.37 % 2.4).toFixed(2)}s"></i>`;
      n++;
    }
  }
  box.innerHTML = `<svg aria-hidden="true"><path d="${d}" fill="none" stroke="#1d2a22" stroke-width="2"/></svg>` + html;
}
buildLights();

// ---------- Bokeh ----------
const BOKEH = ['rgba(255,214,120,.9)', 'rgba(255,90,90,.8)', 'rgba(120,220,160,.8)', 'rgba(255,255,255,.8)'];
for (let i = 0; i < 12; i++) {
  const s = document.createElement('span'), size = 30 + Math.random() * 110;
  s.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 75}%;width:${size}px;height:${size}px;` +
    `--c:${BOKEH[i % BOKEH.length]};--o:${(.15 + Math.random() * .3).toFixed(2)};--t:${(7 + Math.random() * 8).toFixed(1)}s;` +
    `--dl:${(-Math.random() * 12).toFixed(1)}s;--b:${(4 + Math.random() * 8).toFixed(0)}px`;
  $('bokeh').appendChild(s);
}

// ---------- Gentle parallax with the mouse ----------
addEventListener('pointermove', e => {
  const x = (e.clientX / innerWidth - .5), y = (e.clientY / innerHeight - .5);
  $('decor').style.setProperty('--px', (x * -14).toFixed(1) + 'px');
  $('decor').style.setProperty('--py', (y * -8).toFixed(1) + 'px');
});

// ---------- Snow (3 depths), sleigh sparkle trail, shooting stars ----------
const canvas = $('snow'), c = canvas.getContext('2d');
let flakes = [], sparks = [], meteor = null, wind = 0, tick = 0;
function resize() {
  canvas.width = innerWidth; canvas.height = innerHeight;
  flakes = Array.from({ length: Math.min(220, Math.round(innerWidth / 7)) }, () => {
    const z = Math.random();                                  // 0 = far, 1 = near
    return { x: Math.random() * innerWidth, y: Math.random() * innerHeight, z,
      r: 0.6 + z * z * 3.2, s: 0.3 + z * 1.1, d: Math.random() * Math.PI * 2,
      sky: `rgba(150,180,215,${(0.35 + z * 0.6).toFixed(2)})`, night: `rgba(255,255,255,${(0.35 + z * 0.6).toFixed(2)})` };
  });
  buildLights();
}
function snow() {
  tick++;
  c.clearRect(0, 0, canvas.width, canvas.height);
  const onSky = !$('sky').classList.contains('hidden');
  wind = Math.sin(tick / 300) * 0.6;
  for (const f of flakes) {
    f.y += f.s; f.d += 0.01 + f.z * 0.01; f.x += Math.sin(f.d) * 0.4 + wind * f.z;
    if (f.y > canvas.height + 5) { f.y = -5; f.x = Math.random() * canvas.width; }
    if (f.x > canvas.width + 5) f.x = -5; else if (f.x < -5) f.x = canvas.width + 5;
    c.fillStyle = onSky ? f.sky : f.night;
    c.beginPath(); c.arc(f.x, f.y, f.r, 0, Math.PI * 2); c.fill();
  }

  // golden dust behind the sleigh
  if (onSky && $('runner').classList.contains('run')) {
    const r = $('runner').getBoundingClientRect();
    for (let i = 0; i < 3; i++) sparks.push({
      x: r.left + r.width * (0.03 + Math.random() * 0.05), y: r.top + r.height * (0.6 + Math.random() * 0.1),
      vx: -0.6 - Math.random(), vy: 0.2 + Math.random() * 0.6, life: 1, size: 1.4 + Math.random() * 2.6
    });
  }
  c.save(); c.globalCompositeOperation = onSky ? 'source-over' : 'lighter';
  sparks = sparks.filter(p => (p.life -= p.decay || 0.014) > 0);
  for (const p of sparks) {
    p.x += p.vx; p.y += p.vy; p.vy += p.g || 0.01;
    if (p.col) {                                    // confetti from an opened gift
      p.vx *= 0.985; p.rot += p.vr;
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
      c.fillStyle = `rgba(${p.col},${Math.min(1, p.life * 1.5)})`;
      c.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
      c.restore(); continue;
    }
    c.fillStyle = onSky ? `rgba(214,${140 + (p.life * 60) | 0},30,${p.life})` : `rgba(255,${190 + (p.life * 50) | 0},90,${p.life})`;
    c.beginPath(); c.arc(p.x, p.y, p.size * p.life + .4, 0, Math.PI * 2); c.fill();
  }

  // an occasional shooting star over the card scene
  if (!onSky && !meteor && Math.random() < 0.003)
    meteor = { x: Math.random() * canvas.width * 0.6 + canvas.width * 0.2, y: Math.random() * canvas.height * 0.15 + 20, life: 1 };
  if (meteor) {
    meteor.x += 9; meteor.y += 3.5; meteor.life -= 0.02;
    const g = c.createLinearGradient(meteor.x - 120, meteor.y - 46, meteor.x, meteor.y);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(255,246,220,${meteor.life})`);
    c.strokeStyle = g; c.lineWidth = 2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(meteor.x - 120, meteor.y - 46); c.lineTo(meteor.x, meteor.y); c.stroke();
    if (meteor.life <= 0) meteor = null;
  }
  c.restore();
  requestAnimationFrame(snow);
}
addEventListener('resize', resize);
resize(); snow();
