/* Página do celular (a mesma para TV, tablet e notebook): conecta pelo QR code, pede o código da tela e manda listas.
   O link traz #canal.chave.aparelho; nada disso vai para servidor nenhum. */
(function () {
  function $(id) { return document.getElementById(id); }
  var SP = 'sp.con', c = null, h = location.hash.slice(1).split('.');
  try {
    if (/^sp[A-Za-z0-9]{10,}$/.test(h[0]) && h[1]) {
      var info = h[2] ? JSON.parse(Celular.fromUtf8(Celular.b64d(h[2]))) : null; // sem isso é o app antigo da TV (2.0.5)
      c = { canal: h[0], chave: h[1], tipo: info ? info[0] : 'v', nome: info ? String(info[1]) : '', id: info ? String(info[2]) : '', r: info ? info[3] : 2, antigo: !info, itens: [], f: Celular.aleat(9), fase: 'oi', em: Date.now() };
    } else { c = JSON.parse(sessionStorage.getItem(SP)); if (c && Date.now() - c.em > 25 * 60000) c = null; } // a página recarregou: continua de onde estava
  } catch (e) { c = null; }
  var key; try { key = c && Celular.b64d(c.chave); } catch (e) { key = null; }
  function tela(n) { document.body.setAttribute('data-tela', n); }
  if (!key || key.length !== 16 || !(c.r === 9 || Celular.RELAYS[c.r])) { tela('sem'); return; }
  try { history.replaceState(null, '', location.pathname); } catch (e) {} // tira a chave da barra de endereço
  function guarda() { c.em = Date.now(); try { sessionStorage.setItem(SP, JSON.stringify(c)); } catch (e) {} }
  var N = { t: ['o tablet', 'no tablet'], n: ['o notebook', 'no notebook'], v: ['a TV', 'na TV'] }[c.tipo] || ['o aparelho', 'no aparelho'], O = N[0].charAt(0).toUpperCase() + N[0].slice(1);
  [].forEach.call(document.querySelectorAll('[data-o]'), function (e) { e.textContent = e.textContent.replace('{o}', N[0]).replace('{no}', N[1]); });
  $('apn').textContent = c.nome || O.replace(/^(O|A) /, ''); $('apid').textContent = c.id;

  /* ---------- recados ---------- */
  var desde = {}, vistos = {}, relogio = null, parado = false, falhas = 0, volta = 0, usou = Date.now(), espCod = 0, SERV = Celular.RELAYS.length;
  if (!c.eu) { var par = Celular.par(); c.eu = Celular.b64e(par.s); c.pub = Celular.b64e(par.p); }
  function chave() { return c.k ? Celular.b64d(c.k) : key; } // depois do "oi" vale a chave combinada na hora com o aparelho
  /* Manda pelo serviço combinado; se ele recusar ou cair, tenta os outros. É sempre o mesmo recado, e o aparelho só conta uma vez. */
  function manda(o, cb) {
    o.f = c.f; usou = Date.now(); var m = Celular.seal(o.t === 'oi' ? key : chave(), o, c.canal), n = 0; if (!m) { cb('grande'); return; }
    (function vai(r) {
      Celular.pedir('POST', r, c.canal, m, function (s) {
        if (s >= 200 && s < 300) { c.r = r; rapidas = 6; guarda(); cb(''); return; }
        n++;
        if (r === 9 || c.antigo ? n < 3 : n < SERV * 2) { setTimeout(function () { vai(r === 9 || c.antigo ? r : (r + 1) % SERV); }, n % SERV ? 300 : 1500); return; }
        cb(r === 9 ? (s === 404 ? 'Este QR code já foi fechado. Abra outro ' + N[1] + '.' : 'O celular não alcançou ' + N[0] + '. Confira se os dois estão no mesmo Wi-Fi.')
          : navigator.onLine === false ? 'Sem conexão com a internet. Confira e tente de novo.' : 'O serviço de envio recusou esta internet. Desligue o Wi-Fi do celular, use os dados móveis e tente de novo.');
      });
    })(c.r);
  }
  var rapidas = 0; // logo depois de enviar, a resposta vem em segundos: as primeiras consultas são mais seguidas
  var ouvindo = false, outra = false; // uma consulta de cada vez: se pedirem outra no meio, ela sai logo depois desta
  function ouve() {
    clearTimeout(relogio); if (parado) return; if (ouvindo) { outra = true; return; } ouvindo = true;
    var espera = c.fase !== 'lig' || pendente(), curta = rapidas > 0 && rapidas--, r = !curta && c.r !== 9 && !c.antigo && ++volta % 3 === 0 ? (c.r + 1 + (volta / 3 | 0) % (SERV - 1)) % SERV : c.r;
    Celular.pedir('GET', r, c.canal, desde[r] || 'all', function (s, t) {
      ouvindo = false; if (parado) return;
      if (s === 200) { falhas = 0; t.split('\n').forEach(function (l) {
        var ev; try { ev = JSON.parse(l); } catch (e) { return; }
        if (!ev || ev.event !== 'message' || typeof ev.message !== 'string') return; desde[r] = ev.id;
        var m = ev.message.trim(), d; if (vistos[m]) return;
        try { d = (c.k && Celular.open(chave(), m, c.canal)) || Celular.open(key, m, c.canal); } catch (e) { return; }
        if (!d || !d.ack || d.para !== c.f || parado) return; vistos[m] = 1; usou = Date.now(); recebe(d);
      }); } else if (c.r === 9 && s === 404) { fim('Conexão encerrada', 'Abra o QR code de novo ' + N[1] + ' para conectar.'); return; } else falhas++;
      confere(); var ja = outra; outra = false; relogio = setTimeout(ouve, s === 429 ? 12000 : ja ? 400 : falhas ? 5000 : c.r === 9 ? 1200 : curta && espera ? 1500 : espera ? 3000 : Date.now() - usou < 60000 ? 5000 : 12000); // devagar quando nada acontece: os serviços grátis limitam os pedidos
    });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !parado) ouve(); }); // voltou de uma ligação ou de outro app
  window.addEventListener('online', function () { if (!parado) ouve(); });
  function fim(titulo, texto) { parado = true; clearTimeout(relogio); try { sessionStorage.removeItem(SP); } catch (e) {} $('fh').textContent = titulo; $('fp').textContent = texto; tela('fim'); }
  function fase(f) { c.fase = f; guarda(); tela(f); if (f === 'cod') $('cod').focus(); }

  function recebe(d) {
    var a = d.ack;
    if (a === 'ocupado') { if (!c.k) fim('Este QR code já está em uso', 'Um celular já se conectou por ele. Se foi este, volte para a aba que já estava aberta. Se não, feche o QR code ' + N[1] + ' e abra de novo.'); }
    else if (a === 'codigo') {
      if (!c.k) { var k = null; try { k = Celular.combina(Celular.b64d(c.eu), Celular.b64d(String(d.p)), key, c.canal); } catch (e) {} if (!k) return; c.k = Celular.b64e(k); }
      if (c.fase === 'oi') fase('cod');
    }
    else if (!c.k) return; // antes de combinar a chave, nada mais vale
    else if (c.fase === 'lig' && /^(errado|conectado)$/.test(a)) return;
    else if (a === 'errado') { espCod = 0; $('gc').disabled = false; $('cod').value = ''; $('cod').focus(); diz('mc', 'Código errado. ' + (d.resta === 1 ? 'Resta 1 tentativa.' : 'Restam ' + d.resta + ' tentativas.'), true); }
    else if (a === 'bloqueado') fim('Código errado 5 vezes', 'Por segurança, a conexão foi fechada. Abra o QR code de novo ' + N[1] + '.');
    else if (a === 'conectado') { if (c.fase !== 'lig') fase('lig'); }
    else if (a === 'fim') fim('Conexão encerrada', 'A conexão foi fechada ' + N[1] + ' ou ficou muito tempo sem uso. As listas já adicionadas continuam lá. Para mandar outra, abra o QR code de novo.');
    else item(d.id, a, d.msg);
  }

  /* ---------- listas enviadas ---------- */
  var FR = { enviando: 'Enviando…', antiga: 'Enviada. Confirme “Adicionar” na TV.', mudo: 'Sem resposta. Veja se o Still Player está aberto e com internet.', esperando: 'Chegou. Entra quando o vídeo fechar.', baixando: 'Baixando a lista… as grandes demoram um pouco.', ok: 'Adicionada', erro: 'Não deu certo' };
  var itens = {}, dados = {};
  function pendente() { return (c.itens || []).some(function (i) { return !/^(ok|erro|antiga)$/.test(i.est); }); }
  function item(id, est, msg) {
    var e = itens[id], i = (c.itens || []).filter(function (x) { return x.id === id; })[0]; if (!e || !i) return;
    if (/^(ok|erro)$/.test(e.className) || !FR[est]) return; // já terminou
    e.className = est; e.lastChild.textContent = est === 'ok' && msg ? 'Adicionada: ' + msg : est === 'erro' && msg ? msg : FR[est];
    i.est = est; i.msg = msg || ''; i.em = Date.now(); guarda();
    if (est === 'erro' && dados[id] && !$('u').value) { ['u', 'us', 'pw', 'n'].forEach(function (k, j) { $(k).value = dados[id][j]; }); } // não deu certo: devolve o que foi digitado para corrigir
    if (est === 'ok' || est === 'erro') delete dados[id];
  }
  /* O aparelho dá sinal a cada minuto enquanto trabalha. Sem sinal, a tela conta a verdade em vez de ficar "Enviando…" para sempre. */
  function confere() {
    var ag = Date.now();
    if (espCod && ag - espCod > 35000) { espCod = 0; $('gc').disabled = false; diz('mc', O + ' não respondeu. Veja se o código ainda está na tela e toque em Conectar de novo.', true); }
    (c.itens || []).forEach(function (i) { if ((i.est === 'enviando' && ag - i.em > 60000) || (/^(baixando|esperando)$/.test(i.est) && ag - i.em > 200000)) item(i.id, 'mudo'); });
  }
  function novoItem(id, nome, est, msg) {
    var li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span');
    b.textContent = nome; li.appendChild(b); li.appendChild(s); itens[id] = li; $('env').insertBefore(li, $('env').firstChild);
    if (!est) { c.itens = c.itens || []; c.itens.push({ id: id, nome: nome, em: Date.now() }); } item(id, est || 'enviando', msg);
  }
  function diz(id, t, err) { $(id).textContent = t; $(id).className = 'msg' + (err ? ' err' : ''); }

  $('fc').addEventListener('submit', function (e) {
    e.preventDefault(); var v = $('cod').value.replace(/\D/g, '');
    if (v.length !== 4) { diz('mc', 'Digite os 4 números que aparecem ' + N[1] + '.', true); return; }
    $('gc').disabled = true; diz('mc', 'Conferindo…'); espCod = Date.now();
    manda({ t: 'cod', cod: v }, function (er) { if (er) { espCod = 0; $('gc').disabled = false; diz('mc', er, true); } else ouve(); });
  });
  $('cod').addEventListener('input', function () { this.value = this.value.replace(/\D/g, '').slice(0, 4); if (this.value.length === 4 && !$('gc').disabled) $('gc').click(); });

  $('f').addEventListener('submit', function (e) {
    e.preventDefault(); if (c.fase !== 'lig') return;
    function v(i) { return $(i).value.trim(); }
    var d = { t: 'lista', id: Celular.aleat(6), url: v('u'), user: v('us'), pass: v('pw'), name: v('n') };
    if (!d.url) { diz('m', 'Cole o link da lista ou do servidor.', true); $('u').focus(); return; }
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(d.url) && !/^https?:\/\//i.test(d.url)) { diz('m', 'O link precisa começar com http:// ou https://.', true); return; }
    if (!d.user !== !d.pass) { diz('m', 'Para servidor, preencha usuário e senha.', true); return; }
    var big = Celular.tooLong(d);
    if (big) { diz('m', { url: 'O link', user: 'O usuário', pass: 'A senha', name: 'O nome' }[big] + ' tem mais de ' + Celular.LIM[big] + ' caracteres. Confira se colou certo.', true); return; }
    $('go').disabled = true; diz('m', 'Enviando…');
    var nome = d.name || d.url.replace(/^https?:\/\//i, '').split(/[\/?#]/)[0];
    novoItem(d.id, nome); dados[d.id] = ['u', 'us', 'pw', 'n'].map(v); // aparece antes de enviar: a resposta pode chegar primeiro
    manda(d, function (er) {
      $('go').disabled = false;
      if (er && itens[d.id].className === 'enviando') { $('env').removeChild(itens[d.id]); delete itens[d.id]; delete dados[d.id]; c.itens = c.itens.filter(function (i) { return i.id !== d.id; }); guarda(); diz('m', er === 'grande' ? 'O link é grande demais para enviar por aqui. Digite ' + N[1] + '.' : er, true); return; }
      diz('m', ''); if (itens[d.id].className !== 'erro') $('f').reset(); if (c.antigo) item(d.id, 'antiga'); else ouve();
    });
  });
  $('eye').addEventListener('click', function () { var p = $('pw'), s = p.type === 'password'; p.type = s ? 'text' : 'password'; this.textContent = s ? 'Ocultar' : 'Mostrar'; this.setAttribute('aria-pressed', s); });
  $('sair').addEventListener('click', function () { manda({ t: 'tchau' }, function () {}); fim('Desconectado', 'Para mandar outra lista, abra o QR code de novo ' + N[1] + '.'); });
  $('denovo').addEventListener('click', chama);

  /* ---------- começo ---------- */
  function chama() {
    $('denovo').hidden = true; diz('mo', 'Chamando ' + N[0] + '…');
    manda({ t: 'oi', p: c.pub }, function (er) {
      if (er) { diz('mo', er, true); $('denovo').hidden = false; return; }
      ouve();
      setTimeout(function () { if (!parado && c.fase === 'oi') { diz('mo', O + ' não respondeu. Confira se o QR code ainda está aberto e se nenhum outro celular já conectou.', true); $('denovo').hidden = false; } }, 30000);
    });
  }
  if (c.antigo) { c.fase = 'lig'; $('sair').hidden = true; tela('lig'); }
  else if (c.fase === 'oi') { tela('oi'); chama(); }
  else { (c.itens || []).forEach(function (i) { novoItem(i.id, i.nome, i.est, i.msg); }); fase(c.fase); ouve(); }
})();
