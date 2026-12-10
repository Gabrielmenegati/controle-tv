/* Página do celular: lê o canal e a chave do link, cifra a lista e manda para a TV.
   Depois fica ouvindo a resposta cifrada da TV (recebido → baixando → adicionada / erro / recusada). */
(function () {
  var h = location.hash.slice(1).split('.'), topic = h[0], key;
  try { key = /^sp[A-Za-z0-9]{10,}$/.test(topic) && h[1] ? Celular.b64d(h[1]) : null; } catch (e) { key = null; }
  if (!key || key.length !== 16) {
    document.getElementById('app').innerHTML = '<div class="bad"><h1>Abra pelo QR code</h1><p>No Still Player, vá em Minhas listas → Adicionar pelo celular e aponte a câmera do iPhone para o QR code da TV.</p></div>';
    return;
  }
  history.replaceState(null, '', location.pathname); // tira a chave da barra de endereço depois de lida
  var f = document.getElementById('f'), go = document.getElementById('go'), m = document.getElementById('m');
  var dh = document.getElementById('dh'), dp = document.getElementById('dp'), ring = document.getElementById('ring'), sent = false;
  function say(t, err) { m.textContent = t; m.className = 'msg' + (err ? ' err' : ''); }
  function state(title, text, kind) { dh.textContent = title; dp.textContent = text; ring.className = 'ring ' + (kind || 'wait'); }

  /* Espera a TV responder: consulta o canal a cada 2 s por até 3 min. */
  function waitTV(sinceId) {
    var t0 = Date.now(), since = sinceId, seen = {}, last = 'enviado', top = 0;
    (function poll() {
      if (Date.now() - t0 > (last === "baixando" ? 420000 : 180000)) { /* baixando lista grande pode levar minutos */ if (last !== 'ok' && last !== 'erro') state('A TV não respondeu', last === 'baixando' ? 'A TV pode ainda estar terminando: confira em Minhas listas na TV antes de enviar de novo.' : 'Confira se a janela do QR code ainda está aberta na TV e envie de novo.', 'bad'); return; }
      var x = new XMLHttpRequest();
      x.open('GET', 'https://ntfy.sh/' + topic + '/json?poll=1&since=' + since, true); x.timeout = 10000;
      x.onload = function () {
        if (x.status === 200) (x.responseText || '').split('\n').forEach(function (l) {
          var ev; try { ev = JSON.parse(l); } catch (e) { return; }
          if (!ev || ev.event !== 'message' || seen[ev.id]) return; seen[ev.id] = 1; since = ev.id;
          var d = Celular.open(key, String(ev.message || '').trim(), topic);
          if (!d || !d.ack) return; // a própria mensagem ou algo que não é da TV
          if ((d.n || 0) <= top || /^(ok|erro|recusada)$/.test(last)) return; // resposta antiga ou já terminou
          top = d.n || top; last = d.ack; t0 = Date.now(); // cada resposta da TV renova o prazo
          if (d.ack === 'recebido') state('A TV recebeu!', 'Confirme “Adicionar” na TV com o controle.', 'wait');
          else if (d.ack === 'baixando') state('Baixando a lista na TV…', 'Listas grandes podem levar um minuto.', 'wait');
          else if (d.ack === 'ok') state('Lista adicionada!', 'Está pronta na TV' + (d.msg ? ': ' + d.msg : '') + '.', 'ok');
          else if (d.ack === 'recusada') state('A TV recusou', 'Alguém escolheu “Cancelar” na TV. Para tentar de novo, abra o QR code outra vez.', 'bad');
          else if (d.ack === 'erro') state('Não deu certo na TV', String(d.msg || 'Confira o link e a senha.'), 'bad');
        });
        if (last !== 'ok' && last !== 'erro' && last !== 'recusada') setTimeout(poll, 2000);
      };
      x.onerror = x.ontimeout = function () { setTimeout(poll, 4000); };
      x.send();
    })();
  }

  f.addEventListener('submit', function (e) {
    e.preventDefault();
    if (sent) return;
    var url = document.getElementById('u').value.trim(), user = document.getElementById('us').value.trim(), pass = document.getElementById('pw').value.trim(), name = document.getElementById('n').value.trim();
    if (!url) { say('Cole o link da lista ou do servidor.', true); document.getElementById('u').focus(); return; }
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^https?:\/\//i.test(url)) { say('O link precisa começar com http:// ou https://.', true); return; }
    if ((user && !pass) || (!user && pass)) { say('Para servidor, preencha usuário e senha.', true); return; }
    var big = Celular.tooLong({ url: url, user: user, pass: pass, name: name });
    if (big) { say({ url: 'O link', user: 'O usuário', pass: 'A senha', name: 'O nome' }[big] + ' tem mais de ' + Celular.LIM[big] + ' caracteres. Confira se colou certo.', true); return; }
    var msg = Celular.seal(key, { url: url, user: user, pass: pass, name: name }, topic);
    if (!msg) { say('O link é grande demais para enviar por aqui. Use um link mais curto ou digite na TV.', true); return; }
    go.disabled = true; say('Enviando…');
    var x = new XMLHttpRequest();
    x.open('POST', 'https://ntfy.sh/' + topic, true); x.timeout = 15000;
    x.onload = function () {
      go.disabled = false;
      if (x.status >= 200 && x.status < 300) {
        var id = ''; try { id = JSON.parse(x.responseText).id; } catch (e2) {}
        sent = true; say(''); f.reset(); document.body.classList.add('ok');
        state('Enviado', 'Esperando a TV confirmar…', 'wait');
        waitTV(id || 'all');
      } else say('Não deu para enviar (erro ' + x.status + '). Tente de novo.', true);
    };
    x.onerror = x.ontimeout = function () { go.disabled = false; say('Sem internet no celular. Confira a conexão e tente de novo.', true); };
    x.send(msg);
  });
  document.getElementById('eye').addEventListener('click', function () { var pw = document.getElementById('pw'), show = pw.type === 'password'; pw.type = show ? 'text' : 'password'; this.textContent = show ? 'Ocultar' : 'Mostrar'; this.setAttribute('aria-pressed', show); });
})();
