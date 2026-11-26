(function () {
  const $ = (id) => document.getElementById(id);
  const TAM = { repouso: [96, 8], ativa: [216, 34], chamada: [290, 50], aberta: [620, 206] };
  const TAM_LADO = { repouso: [8, 96], ativa: [34, 150], chamada: [50, 200], aberta: [620, 206] };
  const est = { aberta: false, borda: 'topo', mock: false, voz: null, claude: { status: 'ocioso' }, musica: { faixa: '', tocando: false } };
  const dois = (n) => String(n).padStart(2, '0');
  const mmss = (s) => `${dois(Math.floor(s / 60))}:${dois(s % 60)}`;
  const ler = (k, p) => { try { return JSON.parse(localStorage.getItem(k)) ?? p; } catch (e) { return p; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* só não guarda */ } };
  const el = (tag, classe, txt) => {
    const n = document.createElement(tag);
    if (classe) n.className = classe;
    if (txt !== undefined) n.textContent = txt;
    return n;
  };

  /* ===== Modo da ilha ===== */
  const foco = { fase: 'foco', min: ler('ilha-min', { foco: 25, pausa: 5 }), resta: 0, rodando: false, fim: 0 };
  foco.resta = foco.min.foco * 60;
  function compacta() {
    if (est.voz) return { texto: est.voz.texto, sinal: est.voz.ouvindo ? 'onda' : 'voz', icone: 'mic' };
    if (est.claude.status === 'esperando') return { texto: 'Claude espera você', sinal: 'espera', icone: 'sparkles' };
    if (foco.rodando) return { texto: `${foco.fase === 'foco' ? 'Foco' : 'Pausa'} ${mmss(foco.resta)}`, sinal: 'ponto', icone: 'timer' };
    if (est.claude.status === 'trabalhando') return { texto: 'Claude trabalhando', sinal: 'ponto', icone: 'sparkles' };
    if (est.musica.tocando && est.musica.faixa) return { texto: est.musica.faixa, sinal: 'eq', icone: 'music' };
    return null;
  }
  let modo = '';
  let bordaAtual = '';
  function render() {
    const c = compacta();
    const novo = est.aberta ? 'aberta' : est.voz ? 'chamada' : c ? 'ativa' : 'repouso';
    if (c) {
      const d = $('cDir');
      if (d.dataset.chave !== c.sinal) {
        d.dataset.chave = c.sinal;
        const s = el('span', c.sinal === 'eq' ? 'eq' : c.sinal === 'onda' ? 'eq onda' : 'ponto' + (c.sinal === 'espera' ? ' espera' : ''));
        if (c.sinal === 'eq' || c.sinal === 'onda') for (let i = 0; i < 4; i++) s.append(el('i'));
        d.replaceChildren(el('b'), s);
      }
      d.firstChild.textContent = c.texto;
      d.title = c.texto;
      const capa = c.sinal === 'eq' ? est.musica.capa : null;
      $('cEsq').classList.toggle('tem-capa', !!capa);
      $('cEsq').style.backgroundImage = capa ? `url("${capa}")` : '';
      $('cEsq').querySelector('use').setAttribute('href', '#i-' + c.icone);
    }
    if (novo === modo && est.borda === bordaAtual) return;
    modo = novo;
    bordaAtual = est.borda;
    $('ilha').dataset.borda = est.borda;
    $('ilha').dataset.modo = novo;
    $('cheia').inert = novo !== 'aberta';
    window.ilha.tamanho(...(est.borda === 'esquerda' || est.borda === 'direita' ? TAM_LADO : TAM)[novo]);
  }
  window.ilha.aoAbrir((s) => {
    est.aberta = s;
    if (!s && document.activeElement) document.activeElement.blur();
    render();
  });
  window.ilha.aoMudarBorda((b) => { est.borda = b; render(); });
  /* Recolhida, arrasta pela ilha inteira (sem mover = clique, que abre). Aberta, pela faixa de cima. */
  let arrastando = null;
  const caixa = $('ilha');
  const soltar = (clique) => {
    if (!arrastando) return;
    const { recolhida } = arrastando;
    arrastando = null;
    caixa.classList.remove('arrastando');
    window.ilha.arrastar(false, clique === true && recolhida);
  };
  caixa.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (est.aberta && (!e.target.closest('#alca') || e.target.closest('button'))) return;
    arrastando = { recolhida: !est.aberta };
    caixa.setPointerCapture(e.pointerId);
    caixa.classList.add('arrastando');
    window.ilha.arrastar(true);
  });
  caixa.addEventListener('pointermove', (e) => { if (e.buttons === 0) soltar(false); });
  caixa.addEventListener('pointerup', () => soltar(true));
  caixa.addEventListener('pointercancel', () => soltar(false));
  /* O navegador às vezes perde a captura com o botão ainda apertado: retoma, sem encerrar. */
  caixa.addEventListener('lostpointercapture', (e) => {
    if (!arrastando) return;
    try { caixa.setPointerCapture(e.pointerId); } catch (erro) { /* a soltura chega por pointerup ou pointermove */ }
  });
  /* ===== Voz ===== */
  let timerVoz = null;
  function mostrarVoz(texto, ouvindo = false, ms = 0) {
    clearTimeout(timerVoz);
    est.voz = texto ? { texto, ouvindo } : null;
    $('voz').hidden = !texto;
    $('voz').textContent = !texto ? '' : ouvindo ? 'Ouvindo… diga "abrir Spotify", "abrir Google", "pausar música", "reiniciar o PC"…' : texto;
    $('voz').classList.toggle('ouvindo', ouvindo);
    $('ilha').classList.toggle('ouvindo', ouvindo);
    if (ms) timerVoz = setTimeout(() => mostrarVoz(''), ms);
    render();
  }
  window.ilha.aoMudarVoz((v) => {
    if (v.estado === 'escuta') {
      $('escuta').setAttribute('aria-pressed', String(v.ligada));
      $('escutaNome').textContent = v.nome;
      $('escuta').title = v.ligada ? `Escutando: diga "${v.nome}, abrir Spotify". Clique para silenciar.` : 'Liga a escuta pelo nome';
      $('ilha').classList.toggle('escutando', v.ativa);
      if (!v.ligada) mostrarVoz('');
      return;
    }
    if (v.estado === 'silencio') { if (est.voz && est.voz.ouvindo) mostrarVoz(''); return; }
    if (v.estado === 'preparando') { if ($('confirma').hidden) mostrarVoz('Preparando…', false); }
    else if (v.estado === 'ouvindo') mostrarVoz('Ouvindo…', true);
    else if (v.estado === 'feito') mostrarVoz(v.texto, false, 3000);
    else if (v.estado === 'erro') mostrarVoz(v.texto, false, 5000);
    else mostrarVoz('');
  });
  $('escuta').addEventListener('click', () => window.ilha.escutar($('escuta').getAttribute('aria-pressed') !== 'true'));

  /* Contagem de energia: quem conta é o programa; aqui só aparece o número e o Cancelar. */
  window.ilha.aoContar((c) => {
    const novo = c && $('confirma').hidden;
    $('confirma').hidden = !c;
    if (!c) return;
    $('cTitulo').textContent = `${c.real ? '' : '[simulado] '}${c.gerundio} em ${c.resta}…`;
    $('cTexto').textContent = c.real ? 'Salve o que estiver aberto.' : 'Teste: nada vai acontecer de verdade.';
    if (novo) { mostrarVoz(''); $('cNao').focus(); }
  });
  $('cNao').addEventListener('click', () => window.ilha.cancelarEnergia());
  $('fechar').addEventListener('click', (e) => { e.stopPropagation(); window.ilha.fechar(); });
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return;
    if (!$('confirma').hidden) { $('cNao').click(); return; }
    if (est.voz && est.voz.ouvindo) { window.ilha.cancelarVoz(); return; }
    window.ilha.fechar();
  });

  const abas = document.querySelectorAll('[data-aba]');
  abas.forEach((b) => b.addEventListener('click', () => {
    abas.forEach((x) => x.classList.toggle('ativa', x === b));
    document.querySelectorAll('[data-vista]').forEach((v) => { v.hidden = v.dataset.vista !== b.dataset.aba; });
    if (b.dataset.aba === 'claude') { renderClaude(); window.ilha.atualizarClaude(); }
  }));

  function relogio() {
    const d = new Date();
    $('data').replaceChildren(d.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }), el('b', '', `${dois(d.getHours())}:${dois(d.getMinutes())}`));
    renderClaude();
    setTimeout(relogio, (60 - d.getSeconds()) * 1000 + 50);
  }

  /* ===== Música ===== */
  function renderMusica() {
    const m = est.musica;
    $('faixa').textContent = m.faixa || 'Nada tocando';
    $('artista').textContent = m.faixa ? m.artista || '—' : 'Abra um player de música';
    $('capa').classList.toggle('tem-capa', !!m.capa);
    $('capa').style.backgroundImage = m.capa ? `url("${m.capa}")` : '';
    $('icoTocar').querySelector('use').setAttribute('href', m.tocando ? '#i-pause' : '#i-play');
    document.querySelectorAll('[data-musica]').forEach((b) => { b.disabled = !m.faixa || !m[b.dataset.musica]; });
    render();
  }
  document.querySelectorAll('[data-musica]').forEach((b) => b.addEventListener('click', () => {
    if (!est.mock) { window.ilha.musicaComando(b.dataset.musica); return; }
    if (b.dataset.musica === 'alternar') { est.musica.tocando = !est.musica.tocando; renderMusica(); }
  }));
  window.ilha.aoMudarMusica((m) => { est.musica = m; renderMusica(); });

  /* ===== Tarefas ===== */
  let tarefas = ler('ilha-tarefas', []);
  if (!Array.isArray(tarefas)) tarefas = [];
  function renderTarefas() {
    const itens = tarefas.map((t, i) => {
      const li = el('li', t.feita ? 'feita' : '');
      const marca = el('button', 't-marca');
      marca.setAttribute('aria-pressed', String(!!t.feita));
      marca.append(el('i'), el('span', '', t.texto));
      marca.addEventListener('click', () => { t.feita = !t.feita; salvar(); });
      const x = el('button', 't-apagar');
      x.setAttribute('aria-label', `Apagar ${t.texto}`);
      x.innerHTML = '<svg class="ic"><use href="#i-x"/></svg>';
      x.addEventListener('click', () => { tarefas.splice(i, 1); salvar(); });
      li.append(marca, x);
      return li;
    });
    $('lista').replaceChildren(...(itens.length ? itens : [el('li', 'vazio', 'Nenhuma tarefa ainda.')]));
  }
  function salvar() { gravar('ilha-tarefas', tarefas); renderTarefas(); }
  /* Com texto pela metade, a ilha não fecha se o mouse sair. */
  function prender() { if (!$('confirma').hidden) return; window.ilha.prender(document.activeElement === $('novaTarefa') && $('novaTarefa').value !== ''); }
  ['input', 'focus', 'blur'].forEach((ev) => $('novaTarefa').addEventListener(ev, prender));
  $('formTarefa').addEventListener('submit', (e) => {
    e.preventDefault();
    const texto = $('novaTarefa').value.trim();
    if (!texto) return;
    tarefas.unshift({ texto, feita: false });
    $('novaTarefa').value = '';
    prender();
    salvar();
  });

  /* ===== Foco ===== */
  let timer = null;
  const total = () => foco.min[foco.fase] * 60;
  const PRESETS = { foco: [15, 25, 45, 60], pausa: [3, 5, 10, 15] };
  function renderFoco() {
    $('tempo').textContent = mmss(foco.resta);
    const pct = Math.round((1 - foco.resta / total()) * 100);
    $('anel').style.strokeDasharray = `${pct} 100`;
    $('anelTxt').textContent = `${pct}%`;
    $('comecar').querySelector('span').textContent = foco.rodando ? 'Pausar' : foco.resta < total() ? 'Continuar' : 'Começar';
    $('comecar').querySelector('use').setAttribute('href', foco.rodando ? '#i-pause' : '#i-play');
    document.querySelectorAll('[data-fase]').forEach((b) => b.classList.toggle('ativa', b.dataset.fase === foco.fase));
    render();
  }
  function parar() { clearInterval(timer); foco.rodando = false; }
  function renderPresets() {
    $('presets').replaceChildren(...PRESETS[foco.fase].map((m) => {
      const b = el('button', m === foco.min[foco.fase] ? 'ativa' : '', m === 60 ? '1 h' : `${m} min`);
      b.addEventListener('click', () => {
        parar();
        foco.min[foco.fase] = m;
        gravar('ilha-min', foco.min);
        foco.resta = total();
        renderPresets();
        renderFoco();
      });
      return b;
    }));
  }
  function trocarFase(f) { parar(); foco.fase = f; foco.resta = total(); renderPresets(); renderFoco(); }
  document.querySelectorAll('[data-fase]').forEach((b) => b.addEventListener('click', () => trocarFase(b.dataset.fase)));
  $('comecar').addEventListener('click', () => {
    if (foco.rodando) {
      parar();
    } else {
      foco.rodando = true;
      foco.fim = Date.now() + foco.resta * 1000;
      timer = setInterval(() => {
        foco.resta = Math.max(0, Math.round((foco.fim - Date.now()) / 1000));
        if (foco.resta > 0) { renderFoco(); return; }
        const eraFoco = foco.fase === 'foco';
        window.ilha.notificar(eraFoco ? 'Foco concluído' : 'Pausa terminada', eraFoco ? 'Hora de uma pausa.' : 'Bora para mais um ciclo.');
        trocarFase(eraFoco ? 'pausa' : 'foco');
      }, 1000);
    }
    renderFoco();
  });

  /* ===== Claude ===== */
  /* Dia da semana, data e hora que a conta informa, e quanto falta. */
  function renova(d) {
    const min = Math.round((d - Date.now()) / 60000);
    if (min <= 0) return 'Renovou agora · atualizando…';
    const inicio = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
    const dias = Math.round((inicio(d) - inicio(new Date())) / 86400000);
    const dia = dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
    const h = Math.floor(min / 60);
    const falta = h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : h > 0 ? `${h} h ${min % 60} min` : `${min} min`;
    return `Renova ${dia} às ${dois(d.getHours())}:${dois(d.getMinutes())} · em ${falta}`;
  }
  function renderClaude() {
    const conta = est.claude.conta;
    [['s', conta && conta.sessao], ['w', conta && conta.semana]].forEach(([p, w]) => {
      const pct = w ? Math.round(w.pct) : 0;
      $(p + 'Pct').textContent = w ? `${pct}%` : '—';
      $(p + 'Barra').style.width = `${pct}%`;
      $(p + 'Barra').className = pct >= 90 ? 'limite' : pct >= 75 ? 'alto' : '';
      const d = w && w.renovaEm ? new Date(Math.round(w.renovaEm / 60000) * 60000) : null;
      $(p + 'Sub').textContent = d ? renova(d) : w ? '' : 'Uso da conta indisponível agora';
    });
    const at = conta && conta.atualizadoEm ? new Date(conta.atualizadoEm) : null;
    $('atualizado').textContent = at ? `Dados da sua conta, atualizados às ${dois(at.getHours())}:${dois(at.getMinutes())}` : '';
    render();
  }
  window.ilha.aoMudarClaude((c) => { est.claude = c; renderClaude(); });

  window.ilha.inicio().then((i) => {
    est.mock = i.mock;
    $('escutaNome').textContent = i.vozNome;
    const d = i.mock ? window.DADOS_EXEMPLO : i;
    est.musica = { ...est.musica, ...d.musica };
    est.claude = { ...est.claude, ...d.claude };
    if (i.mock) est.claude.status = 'ocioso';
    relogio();
    renderMusica();
    renderTarefas();
    renderPresets();
    renderFoco();
    renderClaude();
  });
})();
