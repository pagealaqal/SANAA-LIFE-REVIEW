#!/usr/bin/env node
// Restore a byte-identical original. By default only writes revert/original-restored.html.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '..');
const expected = 'e660fe706a63dae22daafb607279f802387a1a5a540a5a8e32a5492716409f58';
const data = fs.readFileSync(path.join(root, 'backup/old-sanaa-original.html'));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
if (sha(data) !== expected) throw new Error('Backup hash mismatch; nothing restored.');

const apply = process.argv.includes('--apply-to-dev');
const unknown = process.argv.slice(2).filter(a => a !== '--apply-to-dev');
if (unknown.length) throw new Error('Unknown argument: ' + unknown.join(' '));

let target = path.join(dir, 'original-restored.html');
if (apply) {
  target = path.join(root, 'dev/index.html');
  if (fs.existsSync(target)) {
    const saved = path.join(dir, 'dev-before-revert-' + new Date().toISOString().replace(/[:.]/g, '-') + '.html');
    fs.copyFileSync(target, saved, fs.constants.COPYFILE_EXCL);
    console.log('Saved previous dev file to ' + saved);
  }
}
fs.writeFileSync(target, data);
if (sha(fs.readFileSync(target)) !== expected) throw new Error('Restored file verification failed.');
console.log('Restored ' + target + '\nSHA-256 ' + expected);
