/* Still Player — adicionar lista pelo celular.
   A TV mostra um QR code com um canal aleatório e uma chave secreta. O celular abre a página,
   cifra os dados da lista com essa chave e manda pelo ntfy.sh; a TV busca, decifra e adiciona.
   A chave fica só depois do # do link (nunca vai para servidor nenhum), então o ntfy.sh só vê dados embaralhados. */
var Celular = (function () {
  var PAGE = 'https://gabrielmenegati.github.io/controle-tv/l.html#';
  var RELAY = 'https://ntfy.sh/';

  /* ---------- SHA-256 e HMAC (bytes em arrays simples, roda no navegador antigo da TV) ---------- */
  var K256 = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function sha256(b) {
    var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var m = b.slice(), bl = b.length * 8; m.push(0x80); while (m.length % 64 !== 56) m.push(0);
    for (var s = 56; s >= 0; s -= 8) m.push(s >= 32 ? 0 : (bl >>> s) & 255);
    var w = new Array(64);
    for (var o = 0; o < m.length; o += 64) {
      for (var i = 0; i < 16; i++) w[i] = (m[o + i * 4] << 24) | (m[o + i * 4 + 1] << 16) | (m[o + i * 4 + 2] << 8) | m[o + i * 4 + 3];
      for (i = 16; i < 64; i++) {
        var a0 = w[i - 15], a1 = w[i - 2];
        var s0 = ((a0 >>> 7) | (a0 << 25)) ^ ((a0 >>> 18) | (a0 << 14)) ^ (a0 >>> 3);
        var s1 = ((a1 >>> 17) | (a1 << 15)) ^ ((a1 >>> 19) | (a1 << 13)) ^ (a1 >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var A = h[0], B = h[1], C = h[2], D = h[3], E = h[4], F = h[5], G = h[6], H = h[7];
      for (i = 0; i < 64; i++) {
        var S1 = ((E >>> 6) | (E << 26)) ^ ((E >>> 11) | (E << 21)) ^ ((E >>> 25) | (E << 7));
        var t1 = (H + S1 + ((E & F) ^ (~E & G)) + K256[i] + w[i]) | 0;
        var S0 = ((A >>> 2) | (A << 30)) ^ ((A >>> 13) | (A << 19)) ^ ((A >>> 22) | (A << 10));
        var t2 = (S0 + ((A & B) ^ (A & C) ^ (B & C))) | 0;
        H = G; G = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0;
      }
      h[0] = (h[0] + A) | 0; h[1] = (h[1] + B) | 0; h[2] = (h[2] + C) | 0; h[3] = (h[3] + D) | 0;
      h[4] = (h[4] + E) | 0; h[5] = (h[5] + F) | 0; h[6] = (h[6] + G) | 0; h[7] = (h[7] + H) | 0;
    }
    var out = []; for (i = 0; i < 8; i++) out.push((h[i] >>> 24) & 255, (h[i] >>> 16) & 255, (h[i] >>> 8) & 255, h[i] & 255);
    return out;
  }
  function hmac(key, msg) {
    var k = key.length > 64 ? sha256(key) : key.slice(); while (k.length < 64) k.push(0);
    return sha256(k.map(function (x) { return x ^ 0x5c; }).concat(sha256(k.map(function (x) { return x ^ 0x36; }).concat(msg))));
  }
  /* Construção padrão: HMAC-SHA256 como função pseudoaleatória em modo contador (cifra) + HMAC-SHA256 do resultado (selo),
     "cifra-depois-sela" com subchaves separadas. (AES-GCM do Web Crypto não está disponível de forma confiável no Tizen 4.) */
  function stream(key, nonce, data) {
    var out = [];
    for (var i = 0, blk = 0; i < data.length; blk++) {
      var ks = hmac(key, nonce.concat([(blk >>> 24) & 255, (blk >>> 16) & 255, (blk >>> 8) & 255, blk & 255]));
      for (var j = 0; j < 32 && i < data.length; j++, i++) out.push(data[i] ^ ks[j]);
    }
    return out;
  }
  function eq(a, b) { var d = a.length ^ b.length; for (var i = 0; i < a.length && i < b.length; i++) d |= a[i] ^ b[i]; return d === 0; }
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function b64e(b) { var s = '', i; for (i = 0; i + 2 < b.length; i += 3) { var n = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]; s += B64[n >> 18] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63]; } var r = b.length - i; if (r) { n = (b[i] << 16) | ((r > 1 ? b[i + 1] : 0) << 8); s += B64[n >> 18] + B64[(n >> 12) & 63] + (r > 1 ? B64[(n >> 6) & 63] : ''); } return s; }
  function b64d(s) { s = s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); var out = [], acc = 0, bits = 0; for (var i = 0; i < s.length; i++) { var v = B64.indexOf(s[i]); if (v < 0) throw new Error('b64'); acc = (acc << 6) | v; bits += 6; if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 255); } } return out; }
  function utf8(s) { var u = unescape(encodeURIComponent(s)), b = []; for (var i = 0; i < u.length; i++) b.push(u.charCodeAt(i)); return b; }
  function fromUtf8(b) { return decodeURIComponent(escape(String.fromCharCode.apply(null, b))); }
  function rnd(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return Array.prototype.slice.call(a); }
  /* Mensagem = nonce(12) + dados cifrados + selo(16). Uma subchave cifra, outra sela; o selo também cobre o canal,
     então a mensagem só vale para esta TV e esta sessão. O texto vai completado até 512 bytes para não revelar o tamanho da senha. */
  var MAXB = 3000; // bytes; em base64 dá ~4000 caracteres, abaixo do limite de 4096 do ntfy.sh
  function keys(key) { return { e: hmac(key, utf8('cifra')), m: hmac(key, utf8('selo')) }; }
  function open(key, msg, topic) {
    var b; try { b = b64d(msg); } catch (e) { return null; }
    if (b.length < 29 || b.length > MAXB) return null;
    var k = keys(key), nonce = b.slice(0, 12), ct = b.slice(12, b.length - 16), tag = b.slice(b.length - 16);
    if (!eq(hmac(k.m, utf8(topic).concat(nonce, ct)).slice(0, 16), tag)) return null;
    try { return JSON.parse(fromUtf8(stream(k.e, nonce, ct)).replace(/\s+$/, '')); } catch (e) { return null; }
  }
  function seal(key, obj, topic) {
    var pt = utf8(JSON.stringify(obj)); if (pt.length + 28 > MAXB) return null; // grande demais para uma mensagem
    while (pt.length < 512) pt.push(32);
    var k = keys(key), nonce = rnd(12), ct = stream(k.e, nonce, pt);
    return b64e(nonce.concat(ct, hmac(k.m, utf8(topic).concat(nonce, ct)).slice(0, 16)));
  }
  /* Só aceita texto curto nos campos; qualquer coisa estranha vira vazio. */
  /* Mesmos limites nas duas pontas: o celular confere antes de enviar e a TV recusa (não corta) o que passar disso. */
  var LIM = { url: 2048, user: 256, pass: 256, name: 40 };
  function tooLong(d) { for (var k in LIM) if (typeof d[k] === 'string' && d[k].length > LIM[k]) return k; return ''; }
  function clean(d) {
    if (!d || typeof d.url !== 'string' || !d.url.trim() || tooLong(d)) return null;
    return { url: d.url, user: typeof d.user === 'string' ? d.user : '', pass: typeof d.pass === 'string' ? d.pass : '', name: typeof d.name === 'string' ? d.name : '' };
  }

  /* ---------- QR code (modo byte, correção M, versões 1 a 10) ---------- */
  var EC = [null, [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0], [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44]];
  var ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  function gmul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 255; }
  function rsDiv(deg) { var r = []; for (var i = 0; i < deg - 1; i++) r.push(0); r.push(1); var root = 1; for (i = 0; i < deg; i++) { for (var j = 0; j < r.length; j++) { r[j] = gmul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; } root = gmul(root, 2); } return r; }
  function rsRem(data, div) { var r = div.map(function () { return 0; }); data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= gmul(c, f); }); }); return r; }
  function qr(text) {
    var bytes = utf8(text), ver, e;
    for (ver = 1; ver <= 10; ver++) { e = EC[ver]; var cap = (e[1] * e[2] + e[3] * e[4]) * 8; if (4 + (ver < 10 ? 8 : 16) + bytes.length * 8 <= cap) break; }
    if (ver > 10) throw new Error('texto grande demais para o QR');
    var nData = e[1] * e[2] + e[3] * e[4], bits = [];
    function put(v, n) { for (var i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); }
    put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, nData * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    var data = []; for (var i = 0; i < bits.length; i += 8) { var v = 0; for (var j = 0; j < 8; j++) v = (v << 1) | bits[i + j]; data.push(v); }
    for (var p = 0xec; data.length < nData; p ^= 0xec ^ 0x11) data.push(p);
    var blocks = [], div = rsDiv(e[0]), k = 0;
    for (i = 0; i < e[1] + e[3]; i++) { var len = i < e[1] ? e[2] : e[4], d = data.slice(k, k + len); k += len; blocks.push([d, rsRem(d, div)]); }
    var all = [], maxLen = Math.max(e[2], e[4]);
    for (i = 0; i < maxLen; i++) blocks.forEach(function (b) { if (i < b[0].length) all.push(b[0][i]); });
    for (i = 0; i < e[0]; i++) blocks.forEach(function (b) { all.push(b[1][i]); });
    var n = ver * 4 + 17, mod = [], fn = [];
    for (i = 0; i < n; i++) { mod.push(new Array(n).fill(0)); fn.push(new Array(n).fill(0)); }
    function set(x, y, d) { mod[y][x] = d ? 1 : 0; fn[y][x] = 1; }
    for (i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(function (c) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var x = c[0] + dx, y = c[1] + dy, dist = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, dist !== 2 && dist !== 4);
      }
    });
    var al = ALIGN[ver];
    al.forEach(function (ax, ia) { al.forEach(function (ay, ib) {
      if ((ia === 0 && ib === 0) || (ia === 0 && ib === al.length - 1) || (ia === al.length - 1 && ib === 0)) return;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }); });
    function format(mask) {
      var dt = (0 << 3) | mask, r = dt; for (var i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      var b = ((dt << 10) | r) ^ 0x5412;
      function g(i) { return (b >>> i) & 1; }
      for (i = 0; i <= 5; i++) set(8, i, g(i));
      set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8));
      for (i = 9; i < 15; i++) set(14 - i, 8, g(i));
      for (i = 0; i < 8; i++) set(n - 1 - i, 8, g(i));
      for (i = 8; i < 15; i++) set(8, n - 15 + i, g(i));
      set(8, n - 8, 1);
    }
    format(0);
    if (ver >= 7) {
      var r = ver; for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      var vb = (ver << 12) | r;
      for (i = 0; i < 18; i++) { var bit = (vb >>> i) & 1, a = n - 11 + i % 3, b2 = Math.floor(i / 3); set(a, b2, bit); set(b2, a, bit); }
    }
    var bi = 0;
    for (var right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < n; vert++) for (j = 0; j < 2; j++) {
        var x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - vert : vert;
        if (!fn[y][x] && bi < all.length * 8) { mod[y][x] = (all[bi >>> 3] >>> (7 - (bi & 7))) & 1; bi++; }
      }
    }
    var MASKS = [function (x, y) { return (x + y) % 2 === 0; }, function (x, y) { return y % 2 === 0; }, function (x) { return x % 3 === 0; }, function (x, y) { return (x + y) % 3 === 0; },
      function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; }, function (x, y) { return x * y % 2 + x * y % 3 === 0; },
      function (x, y) { return (x * y % 2 + x * y % 3) % 2 === 0; }, function (x, y) { return ((x + y) % 2 + x * y % 3) % 2 === 0; }];
    function apply(m) { for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (!fn[y][x] && MASKS[m](x, y)) mod[y][x] ^= 1; }
    function penalty() {
      var s = 0, dark = 0, x, y;
      function line(get) {
        var run = 1, pen = 0, str = '';
        for (var i = 0; i < n; i++) { str += get(i); if (i && get(i) === get(i - 1)) { run++; if (run === 5) pen += 3; else if (run > 5) pen++; } else run = 1; }
        var pad = '0000' + str + '0000', re = /(?=(00001011101|10111010000))/g; while (re.exec(pad)) { pen += 40; re.lastIndex++; }
        return pen;
      }
      for (y = 0; y < n; y++) s += line(function (i) { return mod[y][i]; });
      for (x = 0; x < n; x++) s += line(function (i) { return mod[i][x]; });
      for (y = 0; y < n - 1; y++) for (x = 0; x < n - 1; x++) { var c = mod[y][x]; if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) s += 3; }
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) dark += mod[y][x];
      return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    }
    var best = 0, bestP = Infinity;
    for (var m = 0; m < 8; m++) { apply(m); format(m); var pp = penalty(); if (pp < bestP) { bestP = pp; best = m; } apply(m); }
    apply(best); format(best);
    return mod;
  }
  function drawQR(canvas, text, px) {
    var m = qr(text), n = m.length, q = 4, size = (n + q * 2) * px, g = canvas.getContext('2d');
    canvas.width = canvas.height = size;
    g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#000';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (m[y][x]) g.fillRect((x + q) * px, (y + q) * px, px, px);
  }

  /* ---------- sessão: gera canal e chave, busca mensagens enquanto a tela estiver aberta ---------- */
  var timer = null, seen = {}, sess = 0;
  var LIFE = 10 * 60 * 1000; // a janela do QR vale 10 minutos; depois disso a TV para de ouvir
  function start(onList, onStatus, onExpire) {
    stop();
    var me = ++sess, t0 = Date.now(), key = rnd(16), topic = 'sp' + b64e(rnd(15)).replace(/[-_]/g, 'x'), since = 'all', badShown = 0;
    function alive() { return me === sess; }
    function later(ms) { if (alive()) timer = setTimeout(poll, ms); }
    function poll() {
      if (!alive()) return;
      if (Date.now() - t0 > LIFE) { stop(); if (onExpire) onExpire(); return; }
      var x = new XMLHttpRequest();
      x.open('GET', RELAY + topic + '/json?poll=1&since=' + since, true); x.timeout = 10000;
      x.onload = function () {
        if (!alive()) return;
        if (x.status === 200) {
          var lines = (x.responseText || '').split('\n'), n = 0;
          for (var i = 0; i < lines.length && n < 20; i++) {
            var ev; try { ev = JSON.parse(lines[i]); } catch (e) { continue; }
            if (!ev || ev.event !== 'message' || seen[ev.id]) continue;
            seen[ev.id] = 1; since = ev.id; n++;
            var data = clean(open(key, String(ev.message || '').trim(), topic));
            if (data) { stop(); onList(data, reply); return; }
            if (onStatus && Date.now() - badShown > 10000) { badShown = Date.now(); onStatus('Chegou uma mensagem que não é deste QR code. Se foi você, envie de novo.'); }
          }
          if (onStatus && Date.now() - badShown > 10000) onStatus('Esperando o celular…');
          later(5000); // a cada 5 s: fica dentro do limite gratuito do ntfy.sh
        } else { if (onStatus) onStatus('O serviço de envio não respondeu, tentando de novo…'); later(6000); }
      };
      x.onerror = x.ontimeout = function () { if (!alive()) return; if (onStatus) onStatus('Sem internet na TV, tentando de novo…'); later(6000); };
      x.send();
    }
    /* Resposta cifrada para o celular: recebido / adicionado / erro. */
    var outQ = [], sending = false, seq = 0; // respostas saem uma de cada vez, na ordem
    function reply(obj) { obj.n = ++seq; var msg = seal(key, obj, topic); if (msg) { outQ.push(msg); flush(); } }
    var tries = 0;
    function flush() {
      if (sending || !outQ.length) return; sending = true;
      var x = new XMLHttpRequest(), msg = outQ[0];
      function ok() { outQ.shift(); tries = 0; sending = false; flush(); }
      function fail() { sending = false; if (++tries >= 4) { ok(); return; } setTimeout(flush, 1500 * tries); } // tenta 4 vezes (1,5 s · 3 s · 4,5 s)
      try { x.open('POST', RELAY + topic, true); x.timeout = 10000; x.onload = function () { if (x.status >= 200 && x.status < 300) ok(); else fail(); }; x.onerror = x.ontimeout = fail; x.send(msg); } catch (e) { fail(); }
    }
    later(400);
    return PAGE + topic + '.' + b64e(key);
  }
  function stop() { sess++; if (timer) clearTimeout(timer); timer = null; }
  return { start: start, stop: stop, drawQR: drawQR, qr: qr, seal: seal, open: open, clean: clean, tooLong: tooLong, LIM: LIM, sha256: sha256, hmac: hmac, b64e: b64e, b64d: b64d, utf8: utf8 };
})();
