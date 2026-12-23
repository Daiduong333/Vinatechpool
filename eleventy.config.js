import fs from 'node:fs';
import path from 'node:path';

export default function (config) {
  config.on('eleventy.before', () => {
    const dataDir = path.resolve('public/data');
    const bundle = {};
    for (const key of ['products', 'projects', 'posts']) {
      bundle[key] = JSON.parse(fs.readFileSync(path.join(dataDir, `${key}.json`), 'utf8'));
    }
    fs.writeFileSync(
      path.join(dataDir, 'fallback-data.js'),
      `window.__VINATECH_FALLBACK_DATA=${JSON.stringify(bundle)};\n`,
      'utf8'
    );
  });

  config.addPassthroughCopy({ public: '/' });
  return { dir: { input: 'src', output: '_site' } };
}
