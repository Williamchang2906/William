const http = require('http'), fs = require('fs');
const { TikTokLiveConnection, WebcastEvent } = require('tiktok-live-connector');
const USER = (process.env.TIKTOK_USERNAME || '').replace('@', '').trim();
const clients = new Set();
let status = 'Menunggu LIVE…';
const send = o => clients.forEach(c => c.write(`data: ${JSON.stringify(o)}\n\n`));
const setStatus = s => { status = s; console.log(s); send({ type: 'status', text: s }); };

http.createServer((req, res) => {
  if (req.url.startsWith('/events')) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    clients.add(res);
    res.write(`data: ${JSON.stringify({ type: 'status', text: status })}\n\n`);
    req.on('close', () => clients.delete(res));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(fs.readFileSync(__dirname + '/index.html'));
}).listen(process.env.PORT || 3000);
setInterval(() => send({ type: 'ping' }), 20000);

function who(d) {
  const u = d.user || d, p = u.profilePicture || {};
  return { id: u.uniqueId || u.displayId, name: u.nickname || u.uniqueId,
    pic: (p.url || p.urls || p.urlList || [])[0] || u.profilePictureUrl || '' };
}

let timer;
const retry = () => { clearTimeout(timer); timer = setTimeout(connect, 20000); };
function connect() {
  if (!USER) return setStatus('TIKTOK_USERNAME belum diisi');
  const t = new TikTokLiveConnection(USER);
  t.on(WebcastEvent.CHAT, d => send({ type: 'chat', ...who(d), text: d.comment || d.content || '' }));
  t.on(WebcastEvent.GIFT, d => {
    const g = d.giftDetails || d.gift || {};
    const name = g.giftName || g.name || d.giftName || '';
    if (/rose|mawar/i.test(name) || String(d.giftId) === '5655') send({ type: 'rose', ...who(d) });
  });
  t.on('disconnected', () => { setStatus('Terputus, mencoba lagi…'); retry(); });
  t.on('error', e => console.log(e.message || e));
  t.connect().then(() => setStatus('TERHUBUNG @' + USER))
    .catch(e => { setStatus('Belum terhubung (pastikan sedang LIVE)'); console.log(e.message); retry(); });
}
connect();
