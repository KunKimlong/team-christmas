// Builds self-contained card pages (work offline, easy to email or host).
//
// One card per person, from people.json:
//   node build.js
//   -> cards/<random slug>/index.html  (photo: photos/<id>.jpg / .jpeg / .png / .webp)
//   -> USERS.md: every person, their role, link and message (private: kept outside cards/). Serve ONLY the cards folder.
//
// A single card, as before:
//   node build.js "Top Management Name" "Your Name / Team"
//   -> index.html                (photo: photo.jpg / .jpeg / .png / .webp)
const fs = require('fs');
const path = require('path');

const DEFAULT_MESSAGE = 'Thank you for your leadership, your trust and your steady support throughout this year. ' +
  'Your vision and guidance have inspired our team and made every milestone possible.';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const read = (...p) => fs.readFileSync(path.join(__dirname, ...p));

// ---------- Shared parts (prepared once) ----------
const dir = path.join(__dirname, 'assets', 'reindeer');
const anim = JSON.parse(fs.readFileSync(path.join(dir, 'animations', '12345.json'), 'utf8'));
for (const a of anim.assets) {            // embed the frame images as data URIs
  if (!a.p) continue;
  a.u = '';
  a.p = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir, 'images', a.p)).toString('base64');
  a.e = 1;
}
const ANIM_JSON = JSON.stringify(anim);
const LOTTIE = read('assets', 'lottie.min.js').toString('utf8');
const mp3 = path.join(__dirname, 'ho-ho-ho-merry-christmas.mp3');
const HOHOHO = fs.existsSync(mp3) ? 'data:audio/mpeg;base64,' + fs.readFileSync(mp3).toString('base64') : '';
// The template keeps its CSS and JS in separate files (src/style.css, src/card.js);
// they are put back inline so every card stays one self-contained file.
const CSS = read('src', 'style.css').toString('utf8');
const JS = read('src', 'card.js').toString('utf8');
const TEMPLATE = read('src', 'index.html').toString('utf8')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\r\n' + CSS + '</style>')
  .replace('<script src="card.js"></script>', () => '<script>\r\n' + JS + '</script>');

function photo(base) {                    // base = path without extension
  const types = { jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp' };
  for (const ext of Object.keys(types)) {
    const f = base + '.' + ext;
    if (fs.existsSync(f)) return `data:image/${types[ext]};base64,` + fs.readFileSync(f).toString('base64');
  }
  return '';
}

// Donation QR code: donate-qr (or donate_qr) .png / .jpg / .jpeg / .webp in the project folder (no file = no button)
const DONATE_QR = photo(path.join(__dirname, 'donate-qr')) || photo(path.join(__dirname, 'donate_qr'));

function render({ name, role = '', message = DEFAULT_MESSAGE, from, photoSrc }) {
  return TEMPLATE
    .replace('/*__LOTTIE_LIB__*/', () => LOTTIE)
    .replace('/*__ANIMATION_DATA__*/', () => ANIM_JSON)
    .replace('__HOHOHO_SRC__', () => HOHOHO)
    .replace('__PHOTO_SRC__', () => photoSrc)
    .replace('__DONATE_QR_SRC__', () => DONATE_QR)
    .replaceAll('{{MANAGEMENT_NAME}}', () => esc(name))
    .replaceAll('{{ROLE}}', () => esc(role))
    .replaceAll('{{MESSAGE}}', () => esc(message))
    // no sender name: end the sign-off with a full stop instead of a comma + name
    .replace(',<strong>{{FROM_NAME}}</strong>', () => from ? `,<strong>${esc(from)}</strong>` : '.');
}

if (process.argv[2]) {
  // Single card
  const html = render({
    name: process.argv[2], from: process.argv[3] || '',
    photoSrc: photo(path.join(__dirname, 'photo'))
  });
  fs.writeFileSync(path.join(__dirname, 'index.html'), html);
  console.log('Built index.html (' + Math.round(html.length / 1024) + ' KB) for', process.argv[2]);
} else {
  // One card per person in people.json.
  // "id" is a private, readable name (used for the photo file: photos/<id>.jpg).
  // "slug" is the random part of the link; it is created once and saved back, so links stay the same.
  const PEOPLE_FILE = path.join(__dirname, 'people.json');
  const data = JSON.parse(fs.readFileSync(PEOPLE_FILE, 'utf8'));
  const crypto = require('crypto');
  let changed = false;
  for (const p of data.people) {
    if (!p.slug) { p.slug = crypto.randomBytes(9).toString('base64url'); changed = true; }   // 12 chars
  }
  if (changed) fs.writeFileSync(PEOPLE_FILE, JSON.stringify(data, null, 2) + '\n');

  // cards/ is the only folder the server shares; rebuild it from scratch
  const CARDS = path.join(__dirname, 'cards');
  fs.rmSync(CARDS, { recursive: true, force: true });
  fs.mkdirSync(CARDS);
  // a blank page at the root, so the folder never lists the other cards
  fs.writeFileSync(path.join(CARDS, 'index.html'), '<!DOCTYPE html><meta charset="utf-8"><title>Not found</title><meta name="robots" content="noindex">');

  const seen = new Set(), links = [], rows = [];
  for (const p of data.people) {
    if (!/^[A-Za-z0-9_-]{8,}$/.test(p.slug)) throw new Error(`Bad slug "${p.slug}" for ${p.name}`);
    if (seen.has(p.slug)) throw new Error(`Slug "${p.slug}" is used twice`);
    seen.add(p.slug);
    const photoSrc = photo(path.join(__dirname, 'photos', p.id || p.slug));
    const html = render({ ...p, from: p.from || data.from, photoSrc })
      .replace('<head>', '<head>\n<meta name="robots" content="noindex, nofollow">');
    fs.mkdirSync(path.join(CARDS, p.slug));
    fs.writeFileSync(path.join(CARDS, p.slug, 'index.html'), html);
    links.push(`${p.name.padEnd(18)} ${p.role.padEnd(34)} /${p.slug}/${photoSrc ? '' : '   [no photo yet]'}`);
    rows.push({ ...p, photo: !!photoSrc });
  }
  // private list of everyone and their link (kept outside cards/, so it is never served)
  const base = (data.baseUrl || 'http://localhost:2000').replace(/\/+$/, '');
  const cell = s => String(s).replace(/\|/g, '\\|');
  const md = [
    '# Christmas cards: all users',
    '',
    `Generated by \`node build.js\` on ${new Date().toISOString().slice(0, 10)}. Do not edit by hand: change \`people.json\` and rebuild.`,
    '',
    '> **Private.** Each link is personal. Send each person only their own link, and never share this file.',
    '',
    `Links use the address \`${base}\`. To change it (for example after hosting the cards), set \`"baseUrl"\` in \`people.json\` and rebuild.`,
    '',
    '## Links',
    '',
    '| # | Name | Role | Card link | Photo |',
    '|---|------|------|-----------|-------|',
    ...rows.map((r, i) => `| ${i + 1} | ${cell(r.name)} | ${cell(r.role)} | ${base}/${r.slug}/ | ${r.photo ? 'Yes' : 'Missing: add \`photos/' + (r.id || r.slug) + '.jpg\`'} |`),
    '',
    '## Personal messages',
    '',
    ...rows.flatMap(r => [`### ${r.name}`, '', `*${r.role}*`, '', `> ${r.message || DEFAULT_MESSAGE}`, '', `Link: ${base}/${r.slug}/`, '']),
  ].join('\n');
  fs.writeFileSync(path.join(__dirname, 'USERS.md'), md);
  fs.rmSync(path.join(__dirname, 'links.txt'), { force: true });   // replaced by USERS.md
  console.log(links.join('\n'));
}
