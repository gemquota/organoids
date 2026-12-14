import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

// Produces a portable, single-document browser build. Output is intentionally self-contained.
// One-document release target; all runtime modules and atlas artwork are embedded. Verify before publishing.
// Build output includes all app code and vector artwork inline.
const root = process.cwd();
const htmlPath = path.join(root, 'accretion.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'organoids-single-'));
const inlineEntry = path.join(root, '.organoids-single-entry.tmp.js');

function bundle(entry, outfile) {
  execFileSync('npx', [
    '--yes', 'esbuild@0.25.12', entry,
    '--bundle', '--format=iife', '--target=es2022',
    '--minify', '--legal-comments=none', `--outfile=${outfile}`
  ], { cwd: root, stdio: 'inherit' });
  return fs.readFileSync(outfile, 'utf8');
}

try {
  const sliderBundle = bundle(
    path.join(root, 'src/ui/simulation-slider-drawer.js'),
    path.join(tempDir, 'slider.js')
  );

  const mainMatch = html.match(/<script\s+type=["']module["']>([\s\S]*?)<\/script>/i);
  if (!mainMatch) throw new Error('Could not find the inline simulation module script.');
  fs.writeFileSync(inlineEntry, mainMatch[1]);
  const mainBundle = bundle(inlineEntry, path.join(tempDir, 'main.js'));

  const sprite = fs.readFileSync(path.join(root, 'assets/atlas/entities.svg'), 'utf8');
  const spriteMatch = sprite.match(/<svg\b[^>]*>([\s\S]*)<\/svg>\s*$/i);
  if (!spriteMatch) throw new Error('Could not parse the entity atlas SVG.');
  const spriteMarkup = '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">' + spriteMatch[1] + '</svg>';

  let output = html
    .replace(/<script\s+type=["']module["']\s+src=["']\.\/src\/ui\/simulation-slider-drawer\.js["']><\/script>/i,
      '<script>\n' + sliderBundle + '\n</script>')
    .replace(mainMatch[0], '<script>\n' + mainBundle + '\n</script>')
    .replace(/assets\/atlas\/entities\.svg#/g, '#');

  output = output.replace(/<canvas\s+id=["']c["']><\/canvas>/i, spriteMarkup + '\n<canvas id="c"></canvas>');
  if (/src=["'][^"'#]+\.(?:js|svg)/i.test(output)) {
    throw new Error('Standalone output still contains an external JS or SVG asset reference.');
  }

  const outDir = path.join(root, 'dist');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'organoids-single.html');
  fs.writeFileSync(outPath, output);
  console.log(`Built ${outPath} (${Buffer.byteLength(output).toLocaleString()} bytes)`);
} finally {
  try { fs.unlinkSync(inlineEntry); } catch {}
  fs.rmSync(tempDir, { recursive: true, force: true });
}
