import fs from 'node:fs';

const file = 'dist/organoids-single.html';
const html = fs.readFileSync(file, 'utf8');
const bytes = Buffer.byteLength(html);
if (bytes < 500_000) throw new Error('Standalone HTML is unexpectedly small.');
if (!html.includes('<script>')) throw new Error('Embedded application scripts were not found.');
if (html.includes('./src/') || html.includes('assets/atlas/entities.svg#')) {
  throw new Error('A local source or atlas asset reference remains.');
}
if (!html.includes('entity-quantum-fields')) throw new Error('Embedded entity atlas was not found.');
console.log(`Verified self-contained HTML: ${bytes.toLocaleString()} bytes.`);
