/* Página do celular: lê o canal e a chave do link, cifra a lista e manda para a TV. */
(function () {
  var h = location.hash.slice(1).split('.'), topic = h[0], key;
  try { key = /^sp[A-Za-z0-9]{10,}$/.test(topic) && h[1] ? Celular.b64d(h[1]) : null; } catch (e) { key = null; }
  if (!key || key.length !== 16) {
    document.getElementById('app').innerHTML = '<div class="bad"><h1>Abra pelo QR code</h1><p>No Still Player, vá em Minhas listas → Adicionar pelo celular e aponte a câmera do iPhone para o QR code da TV.</p></div>';
    return;
  }
  history.replaceState(null, '', location.pathname); // tira a chave da barra de endereço depois de lida
  var f = document.getElementById('f'), go = document.getElementById('go'), m = document.getElementById('m');
  function say(t, err) { m.textContent = t; m.className = 'msg' + (err ? ' err' : ''); }
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var url = document.getElementById('u').value.trim(), user = document.getElementById('us').value.trim(), pass = document.getElementById('pw').value.trim(), name = document.getElementById('n').value.trim();
    if (!url) { say('Cole o link da lista ou do servidor.', true); document.getElementById('u').focus(); return; }
    if ((user && !pass) || (!user && pass)) { say('Para servidor, preencha usuário e senha.', true); return; }
    go.disabled = true; say('Enviando…');
    var x = new XMLHttpRequest();
    x.open('POST', 'https://ntfy.sh/' + topic, true); x.timeout = 15000;
    x.onload = function () {
      go.disabled = false;
      if (x.status >= 200 && x.status < 300) { say(''); f.reset(); document.body.classList.add('ok'); }
      else say('Não deu para enviar (erro ' + x.status + '). Tente de novo.', true);
    };
    x.onerror = x.ontimeout = function () { go.disabled = false; say('Sem internet no celular. Confira a conexão e tente de novo.', true); };
    x.send(Celular.seal(key, { url: url, user: user, pass: pass, name: name }, topic));
  });
  document.getElementById('eye').addEventListener('click', function () { var pw = document.getElementById('pw'), show = pw.type === 'password'; pw.type = show ? 'text' : 'password'; this.textContent = show ? 'Ocultar' : 'Mostrar'; this.setAttribute('aria-pressed', show); });
  document.getElementById('again').addEventListener('click', function () { document.body.classList.remove('ok'); document.getElementById('u').focus(); });
})();
