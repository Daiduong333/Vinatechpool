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

  // Auto-inject author box into any future static HTML handbooks copied to _site
  config.on('eleventy.after', ({ dir }) => {
    const outDir = path.resolve(dir.output);
    const skip = new Set(['index.html', 'chinh-sach-bao-mat.html', 'chinh-sach-cookie.html', 'chinh-sach-bao-hanh-thanh-toan.html', 'dieu-khoan-su-dung.html']);
    const snippet = `\n    <aside class="vt-author-box" aria-label="Thông tin tác giả">\n      <img src="/assets/brand/luong-dai-duong.png" alt="Lương Đại Dương - Kỹ sư xây dựng công trình thủy" class="vt-author-avatar" width="64" height="64">\n      <div class="vt-author-meta">\n        <div class="vt-author-kicker">Tác giả chuyên môn</div>\n        <div class="vt-author-name">Lương Đại Dương</div>\n        <div class="vt-author-role">Kỹ sư xây dựng công trình thủy</div>\n        <p class="vt-author-bio">Chuyên gia tư vấn thiết kế, thi công kết cấu và hệ thống thủy lực hồ bơi tại VINATECH POOL.</p>\n      </div>\n    </aside>`;
    for (const file of fs.readdirSync(outDir)) {
      if (!file.endsWith('.html') || skip.has(file)) continue;
      const full = path.join(outDir, file);
      let html = fs.readFileSync(full, 'utf8');
      if (!html.includes('vt-author-box') && html.includes('</main>')) {
        fs.writeFileSync(full, html.replace('</main>', snippet + '\n    </main>'), 'utf8');
      }
    }
  });

  return { dir: { input: 'src', output: '_site' } };
}
