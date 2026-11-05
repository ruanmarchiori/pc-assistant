/* Demonstração para o navegador. Esta ponte ocupa o lugar da que existe no programa de verdade:
   a interface é a mesma, mas aqui tudo é simulado, com dados fictícios. Nada acessa o computador
   de quem visita, nada é enviado e nada é baixado. */
(function () {
  const tela = document.getElementById('tela');
  const painel = document.getElementById('painel');
  const pilula = document.getElementById('pilula');
  const estreito = () => matchMedia('(max-width: 760px)').matches;
  const atraso = (valor) => Promise.resolve(valor);
  const HORA = 60 * 60 * 1000;

  const config = { shortcut: 'Control+Alt+Space', port: 47821, dailyTokenLimit: 2000000, panel: { width: 680, height: 224 }, powerReal: false };

  /* Aviso rápido no mesmo lugar dos avisos do programa. */
  let avisoTimer = null;
  function aviso(texto) {
    const el = document.getElementById('aviso');
    el.textContent = texto;
    el.classList.add('mostrar');
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => el.classList.remove('mostrar'), 3200);
  }

  /* ===== Janela simulada: em vez da tela do Windows, a área do desenho ===== */
  let aoMudarModo = () => {};
  let aoChegarNaBorda = () => {};
  let recolhido = false;
  let lado = 'esquerda';
  let ultimoLado = 'esquerda';
  let pos = null;
  let posPilula = { x: 0, y: 0 };
  let arraste = null;
  let cursor = { x: 0, y: 0 };

  const dentro = (v, min, max) => Math.max(min, Math.min(max, v));
  const medidas = () => ({ L: tela.clientWidth, A: tela.clientHeight, w: config.panel.width, h: config.panel.height });

  function aplicarPainel() {
    if (estreito()) {
      painel.style.left = painel.style.top = painel.style.width = painel.style.height = '';
      return;
    }
    const { L, A, w, h } = medidas();
    if (!pos) pos = { x: Math.round((L - w) / 2), y: A - h - 18 };
    pos.x = dentro(pos.x, 0, Math.max(0, L - w));
    pos.y = dentro(pos.y, 0, Math.max(0, A - h));
    Object.assign(painel.style, { left: `${pos.x}px`, top: `${pos.y}px`, width: `${w}px`, height: `${h}px` });
  }

  function aplicarPilula() {
    const { L, A } = medidas();
    if (lado === 'topo') {
      posPilula.x = dentro(posPilula.x, 0, Math.max(0, L - 270));
      Object.assign(pilula.style, { left: `${posPilula.x}px`, right: 'auto', top: '0', width: '270px', height: '38px' });
    } else {
      posPilula.y = dentro(posPilula.y, 0, Math.max(0, A - 170));
      Object.assign(pilula.style, { left: lado === 'esquerda' ? '0' : 'auto', right: lado === 'direita' ? '0' : 'auto', top: `${posPilula.y}px`, width: '38px', height: '170px' });
    }
  }

  function recolher(alvo) {
    if (recolhido) return;
    const { L, w, h } = medidas();
    const caixa = estreito() ? { x: 0, y: 40, w: L, h: 300 } : { x: pos.x, y: pos.y, w, h };
    let novo = alvo;
    if (novo === 'lateral') novo = caixa.x + caixa.w / 2 < L / 2 ? 'esquerda' : 'direita';
    lado = ['topo', 'esquerda', 'direita'].includes(novo) ? novo : ultimoLado;
    ultimoLado = lado;
    recolhido = true;
    if (lado === 'topo') posPilula.x = caixa.x + caixa.w / 2 - 135;
    else posPilula.y = caixa.y + caixa.h / 2 - 85;
    aoMudarModo('recolhido', lado);
    aplicarPilula();
  }

  function expandir() {
    if (!recolhido) return;
    recolhido = false;
    pilula.removeAttribute('style');
    const { L, A, w, h } = medidas();
    if (!estreito()) {
      if (lado === 'topo') pos = { x: posPilula.x + 135 - w / 2, y: 8 };
      else pos = { x: lado === 'esquerda' ? 8 : L - w - 8, y: dentro(posPilula.y + 85 - h / 2, 8, Math.max(8, A - h - 8)) };
    }
    aoMudarModo('normal');
    aplicarPainel();
  }

  /* Arraste: a interface avisa início e fim; aqui o painel segue o ponteiro dentro da área. */
  document.addEventListener('pointerdown', (e) => { cursor = { x: e.clientX, y: e.clientY }; }, true);
  document.addEventListener('pointermove', (e) => {
    cursor = { x: e.clientX, y: e.clientY };
    if (arraste) moverArraste();
  }, true);

  function moverArraste() {
    const dx = cursor.x - arraste.cx;
    const dy = cursor.y - arraste.cy;
    if (!arraste.moveu && Math.abs(dx) <= 4 && Math.abs(dy) <= 4) return;
    arraste.moveu = true;
    const { L, A, w, h } = medidas();
    if (recolhido) {
      if (lado === 'topo') posPilula.x = arraste.x + dx;
      else posPilula.y = arraste.y + dy;
      aplicarPilula();
      return;
    }
    pos = { x: dentro(arraste.x + dx, 0, L - w), y: dentro(arraste.y + dy, 0, A - h) };
    aplicarPainel();
    let borda = null;
    if (pos.y <= 0) borda = 'topo';
    else if (pos.x <= 0) borda = 'esquerda';
    else if (pos.x >= L - w) borda = 'direita';
    if (borda !== arraste.borda) {
      arraste.borda = borda;
      aoChegarNaBorda(borda !== null);
    }
  }

  function arrasteInicio() {
    /* No celular o painel fica fixo, para o dedo poder rolar a página. */
    if (!recolhido && estreito()) return;
    arraste = { cx: cursor.x, cy: cursor.y, x: recolhido ? posPilula.x : pos.x, y: recolhido ? posPilula.y : pos.y, moveu: false, borda: null };
  }

  function arrasteFim() {
    if (!arraste) return;
    const alvo = recolhido ? null : arraste.borda;
    arraste = null;
    aoChegarNaBorda(false);
    if (alvo) recolher(alvo);
  }

  addEventListener('resize', () => { if (recolhido) aplicarPilula(); else aplicarPainel(); });

  /* ===== Claude Code fictício: o cartão passa pelos estados sozinho ===== */
  let aoMudarClaude = () => {};
  const claudeBase = {
    projeto: 'meu-projeto', sessoesHoje: 2, tokensHoje: 0, tokensLimite: 2000000, tokensPct: 0, erroServidor: null,
    conta: {
      sessao: { pct: 36, renovaEm: Date.now() + 2 * HORA },
      semana: { pct: 68, renovaEm: Date.now() + 3 * 24 * HORA },
      atualizadoEm: Date.now()
    }
  };
  const ESTADOS = [
    { status: 'trabalhando', pedido: 'Ajuste o layout da página inicial e confira no celular' },
    { status: 'esperando', pedido: 'Ajuste o layout da página inicial e confira no celular' },
    { status: 'trabalhando', pedido: 'Ajuste o layout da página inicial e confira no celular' },
    { status: 'ocioso', pedido: 'Ajuste o layout da página inicial e confira no celular' }
  ];
  let estadoAtual = 0;
  const claudeAgora = () => ({ ...claudeBase, ...ESTADOS[estadoAtual] });
  setInterval(() => {
    estadoAtual = (estadoAtual + 1) % ESTADOS.length;
    if (estadoAtual === 0) {
      const s = claudeBase.conta.sessao;
      s.pct = s.pct >= 60 ? 36 : s.pct + 2;
    }
    claudeBase.conta.atualizadoEm = Date.now();
    aoMudarClaude(claudeAgora());
  }, 5000);

  /* ===== Música fictícia ===== */
  let aoMudarMusica = () => {};
  const capa = (a, b) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="80" height="80" fill="url(#g)"/><circle cx="40" cy="40" r="15" fill="#fff" opacity=".85"/></svg>`)}`;
  const FAIXAS = [
    { faixa: 'Faixa de demonstração', artista: 'Artista fictício', capa: capa('#ff8a4c', '#c8343f') },
    { faixa: 'Segunda faixa', artista: 'Artista fictício', capa: capa('#9b7bff', '#3b4fe0') },
    { faixa: 'Terceira faixa', artista: 'Outro artista', capa: capa('#2dd4bf', '#0b7fa8') }
  ];
  let faixaAtual = 0;
  let tocando = true;
  const musicaAgora = () => ({ ...FAIXAS[faixaAtual], tocando, anterior: true, alternar: true, proxima: true });

  /* ===== A mesma interface que o programa de verdade usa ===== */
  window.pc = {
    info: () => atraso({ mock: false, focoCurto: false, versao: 'demo', atalho: config.shortcut, atalhoConfigurado: config.shortcut, pastaDados: '', arquivoLog: '' }),
    config: () => atraso(config),
    salvarConfig: (d) => {
      const erros = [];
      if (!Number.isInteger(d.port) || d.port < 1024 || d.port > 65535) erros.push('A porta deve ficar entre 1024 e 65535.');
      if (!Number.isInteger(d.dailyTokenLimit) || d.dailyTokenLimit < 1000) erros.push('O limite de tokens deve ser de pelo menos 1.000.');
      if (!Number.isInteger(d.panel.width) || d.panel.width < 640 || d.panel.width > 1100) erros.push('A largura deve ficar entre 640 e 1100.');
      if (!Number.isInteger(d.panel.height) || d.panel.height < 214 || d.panel.height > 400) erros.push('A altura deve ficar entre 214 e 400.');
      if (erros.length) return atraso({ ok: false, erro: erros.join(' ') });
      Object.assign(config, d);
      aplicarPainel();
      return atraso({ ok: true, cfg: config, atalho: config.shortcut });
    },
    pausarAtalho: () => {},
    retomarAtalho: () => {},
    abrirPastaDados: () => {},
    definirPowerReal: () => atraso(false),
    /* Energia: só a confirmação e a contagem. Nesta página não existe como agir no computador. */
    energia: () => atraso({ ok: true, simulado: true }),
    claude: () => atraso(claudeAgora()),
    aoMudarClaude: (fn) => { aoMudarClaude = fn; },
    musica: () => atraso(musicaAgora()),
    musicaComando: (acao) => {
      if (acao === 'alternar') tocando = !tocando;
      if (acao === 'proxima') { faixaAtual = (faixaAtual + 1) % FAIXAS.length; tocando = true; }
      if (acao === 'anterior') { faixaAtual = (faixaAtual + FAIXAS.length - 1) % FAIXAS.length; tocando = true; }
      aoMudarMusica(musicaAgora());
      return atraso({ ok: true });
    },
    aoMudarMusica: (fn) => { aoMudarMusica = fn; },
    notificar: () => {},
    ocultar: () => recolher(),
    recolher,
    expandir,
    aoMudarModo: (fn) => { aoMudarModo = fn; },
    arrasteInicio,
    arrasteFim,
    aoChegarNaBorda: (fn) => { aoChegarNaBorda = fn; },
    sair: () => aviso('Na demonstração, o painel fica sempre aqui.'),
    log: () => {}
  };

  /* O interruptor de execução real fica só de enfeite aqui: não há o que executar. */
  document.addEventListener('change', (e) => {
    if (!e.target.classList || !e.target.classList.contains('js-power-real')) return;
    e.stopImmediatePropagation();
    e.target.checked = false;
    aviso('Na demonstração, nenhuma ação é executada de verdade.');
  }, true);

  aplicarPainel();
})();
