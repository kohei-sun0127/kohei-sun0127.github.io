// noteとInstagramの最新投稿を取ってきて data/feed.json に保存する（GitHub Actionsが定期実行）
// 外部ライブラリ不要。Node 20以上。
import fs from 'node:fs';

const NOTE_RSS = 'https://note.com/kohei_sun0127/rss';
const BEHOLD = process.env.BEHOLD_FEED_URL || ''; // Instagram（Behold のJSONフィードURL。未設定なら空）
const OUT = 'data/feed.json';
const MAX = 6;

const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { note: [], instagram: [] };
const decode = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const tag = (xml, name) => { const m = xml.match(new RegExp('<' + name + '[^>]*>([\\s\\S]*?)</' + name + '>')); return m ? decode(m[1]).trim() : ''; };
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/続きをみる\s*$/, '').replace(/\s+/g, ' ').trim();

async function note() {
  const xml = await (await fetch(NOTE_RSS, { headers: { 'user-agent': 'kohei-site-feed' } })).text();
  const items = xml.split('<item>').slice(1).map(x => x.split('</item>')[0]);
  if (!items.length) throw Error('note RSS empty');
  return items.slice(0, MAX).map(x => {
    const title = tag(x, 'title');
    let ex = text(tag(x, 'description'));
    if (ex.startsWith(title)) ex = ex.slice(title.length).trim();
    return { title, url: tag(x, 'link'), date: new Date(Date.parse(tag(x, 'pubDate')) + 9 * 3600e3).toISOString().slice(0, 10), image: tag(x, 'media:thumbnail'), excerpt: [...ex].slice(0, 60).join('') };
  });
}

async function instagram() {
  if (!BEHOLD) return old.instagram || [];
  const j = await (await fetch(BEHOLD)).json();
  return (j.posts || []).slice(0, MAX).map(p => ({
    url: p.permalink,
    image: (p.sizes && (p.sizes.medium?.mediaUrl || p.sizes.large?.mediaUrl)) || p.thumbnailUrl || p.mediaUrl,
    caption: [...(p.prunedCaption || p.caption || '')].slice(0, 80).join(''),
    date: (p.timestamp || '').slice(0, 10)
  })).filter(p => p.url && p.image);
}

const out = { updated: new Date().toISOString().slice(0, 10), note: old.note || [], instagram: old.instagram || [] };
try { out.note = await note(); } catch (e) { console.error('note:', e.message); }
try { out.instagram = await instagram(); } catch (e) { console.error('instagram:', e.message); }
const same = JSON.stringify({ ...out, updated: '' }) === JSON.stringify({ ...old, updated: '' });
if (!same) { fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n'); console.log('updated', out.note.length, 'note /', out.instagram.length, 'instagram'); }
else console.log('no change');
