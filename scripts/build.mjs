import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Script } from 'node:vm';

const skill = fileURLToPath(new URL('..', import.meta.url));
const library = join(skill, 'assets', 'library');
const { values } = parseArgs({ options: {
  story: { type: 'string' },
  assets: { type: 'string', multiple: true, default: [] },
  out: { type: 'string' },
  kit: { type: 'boolean' },
  overwrite: { type: 'boolean' },
  'check-only': { type: 'boolean' },
  aspect: { type: 'string', default: '9x16' },
} });

if (!values.story || (!values.out && !values['check-only'])) {
  console.error('用法  node scripts/build.mjs --story story.js --out film.html [--kit] [--assets SVG目录] [--check-only]');
  process.exit(2);
}

if (!['9x16', '16x9'].includes(values.aspect)) throw new Error('--aspect 只能是 9x16 或 16x9');
const source = resolve(values.story);
const story = await readFile(source, 'utf8');
new Script(story, { filename: source });

const [catalogJson, tokenJson, azureTokenJson, css, kit, preview, animationSource, animationJson] = await Promise.all([
  readFile(join(library, 'library.json'), 'utf8'),
  readFile(join(library, 'tokens.json'), 'utf8'),
  readFile(join(library, 'Azure', 'tokens.json'), 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  }),
  readFile(join(library, 'tokens.css'), 'utf8'),
  readFile(join(skill, 'assets', 'scene-kit.js'), 'utf8'),
  readFile(join(skill, 'assets', 'preview.html'), 'utf8'),
  values.kit ? readFile(join(skill, 'assets', 'animation-kit.js'), 'utf8') : '',
  values.kit ? readFile(join(library, 'animation.json'), 'utf8') : undefined,
]);

const builtin = Object.entries(JSON.parse(catalogJson));
const drawings = Object.fromEntries(await Promise.all(builtin.map(async ([name, path]) =>
  [name, await readFile(join(library, path), 'utf8')])));
const customCharacters = [];
for (const directory of values.assets) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.svg')) continue;
    const id = basename(entry.name, '.svg');
    if (!/^[a-z][a-z0-9-]*$/.test(id) || Object.hasOwn(drawings, id)) {
      throw new Error('SVG 文件名应为小写英文短名且避开现有素材名  ' + entry.name);
    }
    drawings[id] = await readFile(join(directory, entry.name), 'utf8');
    if (/viewBox\s*=\s*["']\s*0[ ,]+0[ ,]+400[ ,]+800\s*["']/.test(drawings[id])) customCharacters.push(id);
  }
}
for (const [id, svg] of Object.entries(drawings)) {
  if (!/<svg\b[^>]*\bviewBox\s*=/.test(svg) || /<(?:script|foreignObject)\b|\bon\w+\s*=|\b(?:href|src)\s*=\s*["']\s*[^#"'\s]|@import/i.test(svg)) {
    throw new Error('SVG 需要 viewBox 和本地矢量图层  ' + id);
  }
}

if (customCharacters.length) {
  console.warn(`⚠ 自定义角色 SVG：${customCharacters.join('、')}`);
  console.warn('  规范：动作一律用 pose() 转动原图层，禁止为伸手、抓握、转头等动作另画姿势图（见 references/action-breakdown.md）。');
  console.warn('  确实是新角色时：必须从最接近的原画复制修改，交付时附与原画同尺并排的对照图，并在说明里列出。');
}
const animation = animationJson && JSON.parse(animationJson);
if (animation) {
  const artNames = [...Object.values(animation.characters).map(character => character.art), ...Object.values(animation.props)];
  for (const name of artNames) {
    if (!Object.hasOwn(drawings, name)) throw new Error('动画套件引用了缺失的素材  ' + name);
  }
}

const colors = Object.fromEntries(JSON.parse(tokenJson).color.tokens.map(({ name, value }) => [name, value]));
const azureVariables = [];
for (const { name, value } of azureTokenJson ? JSON.parse(azureTokenJson).color.tokens : []) {
  if (Object.hasOwn(colors, name)) {
    if (colors[name] !== value) throw new Error('阵营色板与共用色值冲突  ' + name);
    continue;
  }
  colors[name] = value;
  azureVariables.push(`  --${name}: ${value};`);
}
const substitutions = {
  TOKENS: azureVariables.length ? css + '\n:root {\n' + azureVariables.join('\n') + '\n}\n' : css,
  DRAWINGS: JSON.stringify({ colors, drawings, animation }).replace(/</g, '\\u003c'),
  KIT: kit,
  ANIMATION: (values.kit ? `window.KIT_FORMAT = ${JSON.stringify(values.aspect === '16x9' ? { w: 1920, h: 1080 } : { w: 1080, h: 1920 })};\n` : '') + animationSource,
  STORY: story.replace(/<\/script/gi, '<\\/script'),
  MOUNT: values.kit ? `start(window.crimsonTitle ?? ${JSON.stringify(basename(source, '.js')).replace(/</g, '\\u003c')});` :
    'Crimson.mount(window.crimsonFilm);',
};
const html = preview.replace(/@@(TOKENS|DRAWINGS|KIT|ANIMATION|STORY|MOUNT)@@/g, (_, marker) => substitutions[marker]);
if (values['check-only']) {
  console.log(`${builtin.length} 个馆藏 SVG，${Object.keys(drawings).length - builtin.length} 个自定义 SVG。工程语法检查通过。`);
} else {
  const output = resolve(values.out);
  if (!output.toLowerCase().endsWith('.html')) throw new Error('输出应为 .html 文件');
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, html, { encoding: 'utf8', flag: values.overwrite ? 'w' : 'wx' });
  console.log(output);
}
