import fs from 'node:fs';

const slugify = s => s.toLowerCase().replace(/đ/g, 'd').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fix = s => (s || '').replace(/(["'])\.\//g, '$1/');

export default () => {
  const used = new Set();
  return JSON.parse(fs.readFileSync('public/data/posts.json', 'utf8')).map((p, i) => {
    let slug = slugify(p.slug || p.title);
    if (used.has(slug)) slug += '-' + (p.id || i);
    used.add(slug);
    return { ...p, slug, content: fix(p.content), image: fix(p.image), pillarUrl: (p.pillarUrl || '').replace(/^\.\//, '/') };
  });
};
