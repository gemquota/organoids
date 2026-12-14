import fs from 'node:fs';
import vm from 'node:vm';

const file = 'dist/organoids-single.html';
const html = fs.readFileSync(file, 'utf8');
if (!html.length) throw new Error('Standalone HTML is empty.');
if (/<script\\b[^>]*\\btype=["']module["']/i.test(html)) throw new Error('Module script remains.');
if (/<script[^>]+src=/i.test(html)) throw new Error('External script reference remains.');
if (/(?:src|href)=["'][^"'#][^"']*\.(?:js|svg)(?:[?#][^"']*)?["']/i.test(html)) {
  throw new Error('External JavaScript or SVG asset reference remains.');
}
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
if (scripts.length < 2) throw new Error('Expected both embedded application scripts.');
for (const [, source] of scripts) new vm.Script(source, { filename: file });
if (!html.includes('id="entity-quantum-fields"') && !html.includes('entity-quantum-fields')) {
  throw new Error('Embedded entity atlas was not found.');
}
console.log(`Verified standalone HTML: ${scripts.length} embedded scripts, ${Buffer.byteLength(html).toLocaleString()} bytes.`);
