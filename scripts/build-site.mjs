import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.resolve(projectRoot, 'dist');
if (outputDir !== path.join(projectRoot, 'dist') || outputDir === projectRoot) {
  throw new Error('Refusing to write outside the project dist directory.');
}

const files = [
  'index.html', 'packing.html', 'styles.css', 'app.js', 'packing.js',
  'manifest.json', 'service-worker.js',
  'data/itinerary.json', 'data/budget.json', 'data/packing.json',
  'icons/Andy.jpg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];

fs.rmSync(outputDir, { recursive: true, force: true });
for (const relativePath of files) {
  const source = path.resolve(projectRoot, relativePath);
  const destination = path.resolve(outputDir, relativePath);
  if (!source.startsWith(`${projectRoot}${path.sep}`) || !destination.startsWith(`${outputDir}${path.sep}`)) {
    throw new Error(`Invalid build path: ${relativePath}`);
  }
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

console.log(`Prepared ${files.length} public site files in ${path.relative(projectRoot, outputDir)}.`);
