/* Demonstração para o navegador. Esta ponte ocupa o lugar da que existe no programa de verdade:
   a interface da ilha é a mesma, mas aqui tudo é simulado, com dados fictícios. Nada acessa o
   computador de quem visita, o microfone nunca é usado e nada é enviado. */
(function () {
  const tela = document.getElementById('tela');
  const janela = document.getElementById('janela');
  const caixa = () => document.getElementById('ilha');
  const MIN = 60 * 1000;
  const HORA = 60 * MIN;
  const atraso = (v) => Promise.resolve(v);
  const ouvintes = {};
  const emitir = (nome, ...a) => (ouvintes[nome] || []).forEach((fn) => fn(...a));
  const ouvir = (nome) => (fn) => { (ouvintes[nome] = ouvintes[nome] || []).push(fn); };

  /* ===== Onde a ilha mora dentro da "tela": topo ou laterais ===== */
  const JANELA = { w: 700, h: 300 };
  const ABERTA = { w: 620, h: 206 };
  let lugar = { borda: 'topo', pos: 0.5 };
  let aberta = false;
  let presa = false;
  const celular = () => tela.clientWidth < ABERTA.w + 24;

  function posicionar() {
    const L = tela.clientWidth;
    const A = tela.clientHeight;
    /* No celular a ilha fica no topo, centralizada, e a versão aberta se ajusta à largura. */
    if (celular()) lugar = { borda: 'topo', pos: 0.5 };
    const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
    let x;
    let y;
    if (lugar.borda === 'topo') {
      const meia = celular() ? L / 2 : ABERTA.w / 2 + 12;
      x = limitar(L * lugar.pos, meia, L - meia) - JANELA.w / 2;
      y = 0;
    } else {
      x = lugar.borda === 'esquerda' ? 0 : L - JANELA.w;
      y = limitar(A * lugar.pos, ABERTA.h / 2 + 8, A - ABERTA.h / 2 - 8) - JANELA.h / 2;
    }
    Object.assign(janela.style, { left: `${Math.round(x)}px`, top: `${Math.round(y)}px` });
    emitir('borda', lugar.borda);
  }

  function definirAberta(sim) {
    if (aberta === sim) return;
    aberta = sim;
    if (!sim) presa = false;
    emitir('aberta', sim);
  }

  /* Recolhe sozinha meio segundo depois de o mouse sair (no celular, ao tocar fora). */
  let timerSair = null;
  tela.addEventListener('pointerover', (e) => { if (caixa().contains(e.target)) clearTimeout(timerSair); });
  tela.addEventListener('pointerout', (e) => {
    if (!aberta || e.pointerType === 'touch' || caixa().contains(e.relatedTarget)) return;
    clearTimeout(timerSair);
    timerSair = setTimeout(() => { if (!presa && !arraste) definirAberta(false); }, 500);
  });
  document.addEventListener('pointerdown', (e) => {
    if (aberta && !presa && !caixa().contains(e.target) && !e.target.closest('.falas')) definirAberta(false);
  });

  /* Arraste: a ilha avisa início e fim; aqui ela segue o ponteiro e gruda na borda mais próxima. */
  let arraste = null;
  let cursor = { x: 0, y: 0 };
  document.addEventListener('pointerdown', (e) => { cursor = { x: e.clientX, y: e.clientY }; }, true);
  document.addEventListener('pointermove', (e) => {
    cursor = { x: e.clientX, y: e.clientY };
    if (!arraste) return;
    if (!arraste.moveu && Math.hypot(cursor.x - arraste.cx, cursor.y - arraste.cy) < 6) return;
    arraste.moveu = true;
    Object.assign(janela.style, { left: `${arraste.x + cursor.x - arraste.cx}px`, top: `${arraste.y + cursor.y - arraste.cy}px` });
  }, true);
  function arrastar(sim, abrir) {
    if (sim) {
      if (celular()) { arraste = { cx: cursor.x, cy: cursor.y, x: 0, y: 0, moveu: false, fixo: true }; return; }
      arraste = { cx: cursor.x, cy: cursor.y, x: janela.offsetLeft, y: janela.offsetTop, moveu: false };
      return;
    }
    if (!arraste) return;
    const { moveu, fixo } = arraste;
    arraste = null;
    if (!moveu || fixo) { if (abrir) definirAberta(true); if (fixo) posicionar(); return; }
    const r = tela.getBoundingClientRect();
    const px = cursor.x - r.left;
    const py = cursor.y - r.top;
    const dist = { topo: py, esquerda: px, direita: r.width - px };
    const borda = Object.keys(dist).reduce((a, b) => (dist[b] < dist[a] ? b : a));
    lugar = { borda, pos: Math.max(0, Math.min(1, borda === 'topo' ? px / r.width : py / r.height)) };
    posicionar();
  }
  addEventListener('resize', posicionar);

  /* ===== Claude Code fictício: o estado muda sozinho ===== */
  const claude = {
    projeto: 'meu-projeto', pedido: '', status: 'ocioso', sessoesHoje: 2,
    conta: { sessao: { pct: 36, renovaEm: Date.now() + 2 * HORA + 14 * MIN }, semana: { pct: 61, renovaEm: Date.now() + 2 * 24 * HORA + 5 * HORA }, atualizadoEm: Date.now() }
  };
  const SEQUENCIA = ['ocioso', 'trabalhando', 'trabalhando', 'esperando', 'ocioso', 'ocioso'];
  let passo = 0;
  setInterval(() => {
    passo = (passo + 1) % SEQUENCIA.length;
    claude.status = SEQUENCIA[passo];
    if (passo === 0) claude.conta.sessao.pct = claude.conta.sessao.pct >= 60 ? 36 : claude.conta.sessao.pct + 3;
    claude.conta.atualizadoEm = Date.now();
    emitir('claude', { ...claude });
  }, 7000);

  /* ===== Música fictícia ===== */
  const capa = (a, b) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="80" height="80" fill="url(#g)"/><circle cx="40" cy="40" r="15" fill="#fff" opacity=".85"/></svg>`)}`;
  const FAIXAS = [
    { faixa: 'Faixa de demonstração', artista: 'Artista fictício', capa: capa('#ff8a4c', '#c8343f') },
    { faixa: 'Segunda faixa', artista: 'Artista fictício', capa: capa('#9b7bff', '#3b4fe0') },
    { faixa: 'Terceira faixa', artista: 'Outro artista', capa: capa('#2dd4bf', '#0b7fa8') }
  ];
  let faixa = 0;
  let tocando = true;
  const musica = () => ({ ...FAIXAS[faixa], tocando, anterior: true, alternar: true, proxima: true });

  /* ===== Orion simulado: os botões abaixo da tela fazem o papel da voz ===== */
  let escutando = true;
  let contagem = null;
  const avisarEscuta = () => emitir('voz', { estado: 'escuta', ligada: escutando, ativa: escutando, nome: 'Orion' });
  function cancelarContagem(texto) {
    if (!contagem) return;
    clearInterval(contagem);
    contagem = null;
    presa = false;
    emitir('contagem', null);
    if (texto) emitir('voz', { estado: 'feito', texto });
  }
  const ACOES = {
    spotify: () => emitir('voz', { estado: 'feito', texto: 'Abrindo o Spotify (simulado)' }),
    google: () => emitir('voz', { estado: 'feito', texto: 'Abrindo o Google (simulado)' }),
    pausar: () => { tocando = false; emitir('musica', musica()); emitir('voz', { estado: 'feito', texto: 'Música pausada' }); },
    reiniciar: () => {
      if (contagem) return;
      emitir('voz', { estado: 'limpar' });
      presa = true;
      definirAberta(true);
      let resta = 10;
      const tick = () => emitir('contagem', { gerundio: 'Reiniciando', resta, real: false });
      tick();
      contagem = setInterval(() => {
        resta -= 1;
        if (resta > 0) { tick(); return; }
        cancelarContagem('[simulado] O PC seria reiniciado agora');
      }, 1000);
    }
  };
  let timerChamada = null;
  document.querySelectorAll('[data-fala]').forEach((b) => b.addEventListener('click', () => {
    if (!escutando) { emitir('voz', { estado: 'feito', texto: 'Ligue o Orion na ilha para ele ouvir' }); return; }
    if (contagem) return;
    clearTimeout(timerChamada);
    emitir('voz', { estado: 'ouvindo' });
    const acao = b.dataset.fala;
    timerChamada = setTimeout(() => (acao === 'chamar' ? emitir('voz', { estado: 'silencio' }) : ACOES[acao]()), acao === 'chamar' ? 4000 : 1100);
  }));

  /* ===== A mesma interface que o programa de verdade usa ===== */
  window.ilha = {
    inicio: () => atraso({ mock: false, vozNome: 'Orion', claude: { ...claude }, musica: musica() }),
    tamanho: () => {},
    prender: (sim) => { presa = sim === true || !!contagem; },
    arrastar,
    atualizarClaude: () => {},
    aoMudarBorda: ouvir('borda'),
    escutar: (sim) => { escutando = sim === true; avisarEscuta(); },
    ouvir: () => {},
    cancelarVoz: () => emitir('voz', { estado: 'cancelado' }),
    cancelarEnergia: () => cancelarContagem('Cancelado'),
    aoContar: ouvir('contagem'),
    aoMudarVoz: ouvir('voz'),
    fechar: () => { cancelarContagem('Cancelado'); definirAberta(false); },
    musicaComando: (acao) => {
      if (acao === 'alternar') tocando = !tocando;
      if (acao === 'proxima') { faixa = (faixa + 1) % FAIXAS.length; tocando = true; }
      if (acao === 'anterior') { faixa = (faixa + FAIXAS.length - 1) % FAIXAS.length; tocando = true; }
      emitir('musica', musica());
      return atraso({ ok: true });
    },
    notificar: () => {},
    aoAbrir: ouvir('aberta'),
    aoMudarClaude: ouvir('claude'),
    aoMudarMusica: ouvir('musica')
  };

  /* Depois que a ilha montou os ouvintes. */
  setTimeout(() => { posicionar(); avisarEscuta(); }, 0);
})();
