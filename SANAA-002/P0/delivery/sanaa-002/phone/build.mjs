// Generate self-contained mobile performance test builds. Does not modify the originals.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '..');
const panel = fs.readFileSync(path.join(dir, 'perf-panel.js'), 'utf8');
const bridge = fs.readFileSync(path.join(root, 'dev/js/sanaa-bridge.js'), 'utf8');
const original = fs.readFileSync(path.join(root, 'backup/old-sanaa-original.html'), 'utf8');
const dev = fs.readFileSync(path.join(root, 'dev/index.html'), 'utf8');

function safe(js) { return js.replace(/<\/script/gi, '<\\/script'); }
for (const [name, source] of [['original', original], ['dev', dev]]) {
  let html = source;
  if (name === 'dev') {
    const tag = '<script src="js/sanaa-bridge.js"><\/script><!-- [SANAA-PATCH 0] -->';
    if (!html.includes(tag)) throw new Error('Bridge script tag not found');
    html = html.replace(tag, () => '<script data-sanaa-test="bridge">\n' + safe(bridge) + '\n<\/script>');
  }
  if (!html.includes('<head>')) throw new Error('head not found');
  const inject = '<head>\n<script data-sanaa-test="performance">\nwindow.__SANAA_PHONE_BUILD=' + JSON.stringify(name) + ';\n' + safe(panel) + '\n<\/script>';
  html = html.replace('<head>', () => inject);
  const file = path.join(dir, 'sanaa-p0-' + name + '-phone.html');
  fs.writeFileSync(file, html);
  console.log(path.relative(root, file), Buffer.byteLength(html), 'bytes', crypto.createHash('sha256').update(html).digest('hex'));
}
