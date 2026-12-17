import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const inputPath = path.join(root, 'app', 'static', 'tailwind-input.css');
const outputPath = path.join(root, 'app', 'static', 'app.css');

const source = fs.readFileSync(inputPath, 'utf8');
const result = await postcss([tailwindcss()]).process(source, {
  from: inputPath,
  to: outputPath,
});

const gradient = /(?:linear|radial|conic)-gradient\s*\(/i;
result.root.walkDecls((declaration) => {
  if (gradient.test(declaration.value)) {
    throw declaration.error('OnlyPhoto UI styles must use gradient-free fills.');
  }
});

fs.writeFileSync(outputPath, result.css, 'utf8');
console.log(`[css:build] Built app/static/app.css (${result.css.length} bytes, zero gradients verified).`);
