/* Interface do painel. Fala com o sistema só pelo objeto window.pc (preload.js). */
(function () {
  const $ = (id) => document.getElementById(id);

  /* Estado mostrado nos cartões. Sem --mock começa "vazio"; a música do Windows e os
     eventos do Claude Code preenchem depois. */
  const estado = {
    claude: { status: 'ocioso', projeto: '', pedido: '', sessoesHoje: 0, tokensHoje: 0, tokensLimite: 0, tokensPct: 0 },
    musica: { tocando: false, faixa: '', artista: '', capa: null, anterior: false, alternar: false, proxima: false },
    foco: { restanteSeg: 25 * 60, ciclosHoje: 0, rodando: false, fase: 'foco' },
    powerReal: false
  };

  /* Erros da interface vão para o log em arquivo, sem travar nada. */
  window.addEventListener('error', (e) => window.pc.log('erro', `${e.message} (${e.filename}:${e.lineno})`));
  window.addEventListener('unhandledrejection', (e) => window.pc.log('erro', String(e.reason)));

  /* ===== Aviso rápido (toast) ===== */
  let avisoTimer = null;
  function aviso(texto, ms = 2800) {
    const el = $('aviso');
    el.textContent = texto;
    el.classList.add('mostrar');
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => el.classList.remove('mostrar'), ms);
  }

  /* ===== Relógio (pt-BR, atualiza na virada de cada minuto) ===== */
  const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const dois = (n) => String(n).padStart(2, '0');
  function atualizarRelogio() {
    const d = new Date();
    const hora = `${dois(d.getHours())}:${dois(d.getMinutes())}`;
    $('relogio').innerHTML = `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()} <b>${hora}</b>`;
    $('pilulaHora').textContent = hora;
  }
  function agendarRelogio() {
    atualizarRelogio();
    const d = new Date();
    setTimeout(agendarRelogio, (60 - d.getSeconds()) * 1000 - d.getMilliseconds() + 50);
  }

  /* ===== Cartões ===== */
  const ROTULO_STATUS = { trabalhando: 'Trabalhando', esperando: 'Esperando você', ocioso: 'Ocioso' };
  const DIAS_LONGOS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

  /* Hoje mostra só a hora; outro dia, o dia da semana. Na barra vai curto; na dica, por extenso. */
  function quandoRenova(ms) {
    if (!ms) return { curto: '', longo: '' };
    /* A conta informa o horário com variação de segundos (19:49:59 para 19:50). */
    const d = new Date(Math.round(ms / 60000) * 60000);
    const hora = `${dois(d.getHours())}:${dois(d.getMinutes())}`;
    const agora = new Date();
    const mesmoDia = d.getFullYear() === agora.getFullYear() && d.getMonth() === agora.getMonth() && d.getDate() === agora.getDate();
    return mesmoDia
      ? { curto: `às ${hora}`, longo: `às ${hora}` }
      : { curto: `${DIAS[d.getDay()].toLowerCase()}, ${hora}`, longo: `${DIAS_LONGOS[d.getDay()]}, ${hora}` };
  }

  function renderBarraUso(id, rotulo, pctBruto, quando, dica) {
    const el = $(id);
    el.hidden = false;
    const pct = Math.max(0, Math.min(100, Math.round(pctBruto)));
    el.className = 'uso' + (pct >= 90 ? ' is-limite' : pct >= 75 ? ' is-alto' : '');
    el.querySelector('.uso-rotulo').textContent = rotulo;
    el.querySelector('.uso-pct').textContent = pct + '%';
    el.querySelector('.uso-quando').textContent = quando;
    el.querySelector('.uso-barra i').style.width = pct + '%';
    el.title = dica;
  }

  /* Com a conta disponível: os mesmos números do Claude. Sem ela: a estimativa local, avisando. */
  function renderUso(c) {
    const conta = c.conta;
    if (!conta) {
      renderBarraUso('usoSessao', 'Tokens hoje (estimativa)', c.tokensPct || 0, '',
        `Uso da conta indisponível agora. Estimativa local${c.tokensLimite ? `: ${c.tokensHoje.toLocaleString('pt-BR')} de ${c.tokensLimite.toLocaleString('pt-BR')} tokens` : ''}. Não é a cota real do plano.`);
      $('usoSemana').hidden = true;
      return;
    }
    const atualizado = new Date(conta.atualizadoEm);
    const rodape = `Atualizado às ${dois(atualizado.getHours())}:${dois(atualizado.getMinutes())}.`;
    [['usoSessao', 'Sessão atual', conta.sessao, 'Redefine'], ['usoSemana', 'Esta semana', conta.semana, 'Reinicia']].forEach(([id, rotulo, w, verbo]) => {
      if (!w) { $(id).hidden = true; return; }
      const q = quandoRenova(w.renovaEm);
      renderBarraUso(id, rotulo, w.pct, q.curto, `${Math.round(w.pct)}% usado. ${q.longo ? `${verbo} ${q.longo}. ` : ''}${rodape}`);
    });
  }

  function renderClaude() {
    const c = estado.claude;
    const st = $('claudeStatus');
    st.className = 'claude-status is-' + c.status;
    st.querySelector('b').textContent = ROTULO_STATUS[c.status] || 'Ocioso';
    $('claudeProjeto').textContent = c.projeto || '';
    $('claudePedido').textContent = c.pedido ? `“${c.pedido}”` : '';
    $('claudeSessoes').textContent = c.sessoesHoje;
    $('claudeSessoesRot').textContent = c.sessoesHoje === 1 ? 'sessão hoje' : 'sessões hoje';
    renderUso(c);
  }

  function renderMusica() {
    const m = estado.musica;
    const tem = !!m.faixa;
    const faixa = tem ? m.faixa : 'Nada tocando';
    const artista = tem ? (m.artista || '—') : 'Abra um player de música';
    $('musicaFaixa').textContent = faixa;
    $('musicaArtista').textContent = artista;
    $('playerFaixa').textContent = faixa;
    $('playerArtista').textContent = artista;
    $('playerEstado').textContent = !tem ? 'Nada tocando' : m.tocando ? 'Tocando agora' : 'Pausado';
    const icone = m.tocando ? '#i-pause' : '#i-play';
    $('musicaIcone').querySelector('use').setAttribute('href', icone);
    $('playerIcone').querySelector('use').setAttribute('href', icone);
    [$('musicaCapa'), $('playerCapa')].forEach((el) => {
      el.classList.toggle('tem-capa', !!m.capa);
      el.style.backgroundImage = m.capa ? `url("${m.capa}")` : '';
    });
    /* Sem sessão, ou se o player não oferece o comando, o botão fica apagado. */
    document.querySelectorAll('[data-musica]').forEach((b) => { b.disabled = !tem || !m[b.dataset.musica]; });
  }

  const mmss = (seg) => `${dois(Math.floor(seg / 60))}:${dois(seg % 60)}`;

  function renderFoco() {
    const f = estado.foco;
    const pausa = f.fase === 'pausa';
    $('focoTempo').textContent = mmss(f.restanteSeg);
    $('focoTempoGrande').textContent = mmss(f.restanteSeg);
    $('focoSub').textContent = f.rodando ? (pausa ? 'Pausa…' : 'Focando…') : (f.restanteSeg < duracao(f.fase) ? 'Pausado' : pausa ? 'Hora da pausa' : 'Pronto para começar');
    $('focoFase').textContent = pausa ? `Pausa · ${minutosTexto('pausa')}` : `Foco · ${minutosTexto('foco')}`;
    $('focoCiclos').textContent = `${f.ciclosHoje} ${f.ciclosHoje === 1 ? 'ciclo' : 'ciclos'} hoje`;
    $('focoBtnTexto').textContent = f.rodando ? 'Pausar' : 'Iniciar';
    const icone = f.rodando ? '#i-pause' : '#i-play';
    $('focoIcone').querySelector('use').setAttribute('href', icone);
    document.querySelector('.foco-botoes [data-foco="alternar"] use').setAttribute('href', icone);
  }

  /* Pílula do topo: mostra o que estiver acontecendo de mais importante. */
  function renderPilula() {
    const ponto = $('pilulaPonto');
    let texto = 'Assistente';
    let classe = '';
    if (estado.claude.status === 'trabalhando') { texto = 'Claude trabalhando'; classe = 'is-trabalhando'; }
    else if (estado.claude.status === 'esperando') { texto = 'Claude espera você'; classe = 'is-esperando'; }
    else if (estado.foco.rodando) { texto = `Foco ${mmss(estado.foco.restanteSeg)}`; classe = 'is-trabalhando'; }
    else if (estado.musica.tocando && estado.musica.faixa) { texto = estado.musica.faixa; classe = 'is-tocando'; }
    ponto.className = 'pilula-ponto ' + classe;
    $('pilulaTexto').textContent = texto;
  }

  function renderTudo() { renderClaude(); renderMusica(); renderFoco(); renderPilula(); }

  /* ===== Abas ===== */
  function irPara(aba) {
    document.querySelectorAll('.aba').forEach(b => b.classList.toggle('ativa', b.dataset.aba === aba));
    document.querySelectorAll('.vista').forEach(v => { v.hidden = v.dataset.vista !== aba; });
  }
  document.querySelectorAll('.aba').forEach(b => b.addEventListener('click', () => irPara(b.dataset.aba)));

  /* ===== Claude Code ===== */
  let modoExemplo = false;
  let avisouServidor = false;
  function receberClaude(novo) {
    if (modoExemplo) return;
    estado.claude = novo;
    renderClaude();
    renderPilula();
    if (novo.erroServidor && !avisouServidor) {
      avisouServidor = true;
      aviso(novo.erroServidor, 6000);
    }
  }
  window.pc.aoMudarClaude(receberClaude);

  /* ===== Música ===== */
  async function comandoMusica(acao) {
    /* Dados de exemplo: nada chega ao player de verdade. */
    if (modoExemplo) {
      if (acao === 'alternar') { estado.musica.tocando = !estado.musica.tocando; renderMusica(); renderPilula(); }
      else aviso('[exemplo] Com dados de exemplo o player não é acionado.');
      return;
    }
    try {
      const r = await window.pc.musicaComando(acao);
      if (!r.ok) aviso(r.erro || 'O player não aceitou esse comando.');
    } catch (e) {
      window.pc.log('erro', `música ${acao}: ${e.message}`);
      aviso('Não foi possível enviar o comando ao player.');
    }
  }
  document.querySelectorAll('[data-musica]').forEach(b => b.addEventListener('click', () => comandoMusica(b.dataset.musica)));
  window.pc.aoMudarMusica((novo) => {
    if (modoExemplo) return;
    estado.musica = novo;
    renderMusica();
    renderPilula();
  });

  /* ===== Diálogo de confirmação (energia e interruptor) ===== */
  const dlg = { el: $('dialogo'), aoConfirmar: null, aoCancelar: null, timer: null };
  function abrirDialogo({ icone, alerta, titulo, descricao, confirmar, perigo = true, aoConfirmar, aoCancelar }) {
    clearInterval(dlg.timer);
    $('dlgIcone').className = 'dialogo-icone' + (alerta ? ' is-alerta' : '');
    $('dlgIcone').querySelector('use').setAttribute('href', '#i-' + icone);
    $('dlgTitulo').textContent = titulo;
    $('dlgDescricao').textContent = descricao;
    $('dlgContagem').hidden = true;
    $('dlgConfirmar').hidden = false;
    $('dlgConfirmar').textContent = confirmar;
    $('dlgConfirmar').className = 'btn ' + (perigo ? 'btn-perigo' : '');
    $('dlgCancelar').textContent = 'Cancelar';
    dlg.aoConfirmar = aoConfirmar;
    dlg.aoCancelar = aoCancelar || null;
    dlg.el.hidden = false;
    $('dlgCancelar').focus();
  }
  function fecharDialogo() {
    clearInterval(dlg.timer);
    dlg.el.hidden = true;
    dlg.aoConfirmar = dlg.aoCancelar = null;
  }
  $('dlgConfirmar').addEventListener('click', () => { const fn = dlg.aoConfirmar; if (fn) fn(); });
  $('dlgCancelar').addEventListener('click', () => { const fn = dlg.aoCancelar; fecharDialogo(); if (fn) fn(); });

  /* ===== Energia ===== */
  const ENERGIA = {
    shutdown: { icone: 'power-off', titulo: 'Desligar o PC?', botao: 'Desligar', contagem: true, verbo: 'desligado' },
    restart: { icone: 'rotate-ccw', titulo: 'Reiniciar o PC?', botao: 'Reiniciar', contagem: true, verbo: 'reiniciado' },
    sleep: { icone: 'moon', titulo: 'Suspender o PC?', botao: 'Suspender', contagem: false, verbo: 'suspenso' },
    lock: { icone: 'lock', titulo: 'Bloquear o PC?', botao: 'Bloquear', contagem: false, verbo: 'bloqueado' }
  };

  function renderModoEnergia() {
    const real = estado.powerReal;
    document.querySelectorAll('.js-power-real').forEach((c) => { c.checked = real; });
    const selo = $('energiaModo');
    selo.className = 'selo ' + (real ? 'selo-real' : 'selo-teste');
    selo.textContent = real ? 'Execução REAL ligada' : 'Modo de teste: nada é executado';
  }

  async function executarEnergia(acao) {
    try {
      return await window.pc.energia(acao);
    } catch (e) {
      window.pc.log('erro', `energia ${acao}: ${e.message}`);
      return { ok: false, erro: e.message };
    }
  }

  function pedirEnergia(acao) {
    const a = ENERGIA[acao];
    const real = estado.powerReal;
    abrirDialogo({
      icone: a.icone,
      titulo: a.titulo,
      descricao: (real ? '' : '[Modo de teste] Nada será executado, só registrado no log. ')
        + (a.contagem ? 'Você terá 10 segundos para cancelar.' : real ? 'A ação acontece assim que confirmar.' : ''),
      confirmar: a.botao,
      aoConfirmar: async () => {
        const r = await executarEnergia(acao);
        if (!r.ok) { fecharDialogo(); aviso('Não foi possível: ' + (r.erro || 'erro desconhecido')); return; }
        if (!a.contagem) {
          fecharDialogo();
          if (r.simulado) aviso(`[simulado] ${acao} — o PC seria ${a.verbo} agora`, 3500);
          return;
        }
        contagem(acao, r);
      }
    });
  }

  function contagem(acao, r) {
    const a = ENERGIA[acao];
    let restante = 10;
    $('dlgTitulo').textContent = r.simulado ? `[simulado] ${a.botao} em…` : `${a.botao} em…`;
    $('dlgDescricao').textContent = r.simulado ? `Registrado no log: "[simulado] ${acao}". Nada vai acontecer de verdade.` : 'O Windows vai fechar os programas. Salve o que estiver aberto.';
    $('dlgContagem').hidden = false;
    $('dlgContagem').textContent = restante;
    $('dlgConfirmar').hidden = true;
    $('dlgCancelar').textContent = 'Cancelar';
    dlg.aoConfirmar = null;
    dlg.aoCancelar = async () => {
      const c = await executarEnergia('cancel');
      aviso(c.simulado ? '[simulado] cancelado (shutdown /a)' : c.ok ? 'Cancelado.' : 'Não deu para cancelar: ' + c.erro);
    };
    dlg.timer = setInterval(() => {
      restante -= 1;
      $('dlgContagem').textContent = Math.max(0, restante);
      if (restante <= 0) {
        clearInterval(dlg.timer);
        if (r.simulado) { fecharDialogo(); aviso(`[simulado] ${acao} — o PC seria ${a.verbo} agora`, 3500); }
        else { $('dlgTitulo').textContent = a.botao === 'Desligar' ? 'Desligando…' : 'Reiniciando…'; }
      }
    }, 1000);
  }

  document.querySelectorAll('[data-energia]').forEach(b => b.addEventListener('click', () => pedirEnergia(b.dataset.energia)));

  /* Interruptor "Execução real": ligar pede confirmação com aviso claro; desligar é na hora. */
  document.querySelectorAll('.js-power-real').forEach((c) => c.addEventListener('change', async (e) => {
    if (!e.target.checked) {
      estado.powerReal = await window.pc.definirPowerReal(false);
      renderModoEnergia();
      aviso('Modo de teste ligado de novo.');
      return;
    }
    e.target.checked = false;
    abrirDialogo({
      icone: 'triangle-alert',
      alerta: true,
      titulo: 'Ligar a execução real?',
      descricao: 'Com isto ligado, Desligar, Reiniciar, Suspender e Bloquear agem de verdade no PC (desligar e reiniciar ainda dão 10 s para cancelar). Dá para voltar ao modo de teste a qualquer momento.',
      confirmar: 'Ligar execução real',
      aoConfirmar: async () => {
        estado.powerReal = await window.pc.definirPowerReal(true);
        fecharDialogo();
        renderModoEnergia();
        aviso('Execução real ligada.');
      }
    });
  }));

  /* ===== Foco (Pomodoro 25/5) ===== */
  let focoCurto = false;
  const MINUTOS_PADRAO = { foco: 25, pausa: 5 };
  const MINUTOS_LIMITE = { foco: [1, 180], pausa: [1, 60] };
  const minutosValido = (fase, v) => Number.isInteger(v) && v >= MINUTOS_LIMITE[fase][0] && v <= MINUTOS_LIMITE[fase][1];
  function lerMinutos() {
    let salvo = {};
    try { salvo = JSON.parse(localStorage.getItem('foco-minutos')) || {}; } catch (e) { /* inválido: vale o padrão */ }
    return {
      foco: minutosValido('foco', salvo.foco) ? salvo.foco : MINUTOS_PADRAO.foco,
      pausa: minutosValido('pausa', salvo.pausa) ? salvo.pausa : MINUTOS_PADRAO.pausa
    };
  }
  const minutos = lerMinutos();
  const duracao = (fase) => (focoCurto ? (fase === 'pausa' ? 5 : 10) : minutos[fase] * 60);
  const minutosTexto = (fase) => (focoCurto ? `${duracao(fase)} s` : `${minutos[fase]} min`);
  const chaveCiclos = () => { const d = new Date(); return `foco-ciclos-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`; };
  function lerCiclos() { try { return parseInt(localStorage.getItem(chaveCiclos()), 10) || 0; } catch (e) { return 0; } }
  function gravarCiclos(n) { try { localStorage.setItem(chaveCiclos(), String(n)); } catch (e) { /* sem armazenamento: só não guarda */ } }

  let focoTimer = null;
  let focoFim = 0;
  function tickFoco() {
    const f = estado.foco;
    f.restanteSeg = Math.max(0, Math.round((focoFim - Date.now()) / 1000));
    if (f.restanteSeg === 0) terminarFase();
    renderFoco();
    renderPilula();
  }
  function terminarFase() {
    const f = estado.foco;
    clearInterval(focoTimer);
    f.rodando = false;
    if (f.fase === 'foco') {
      f.ciclosHoje = lerCiclos() + 1;
      gravarCiclos(f.ciclosHoje);
      window.pc.notificar('Foco concluído', `Ciclo ${f.ciclosHoje} de hoje. Hora de uma pausa de ${minutosTexto('pausa')}.`);
      aviso('Foco concluído. Hora da pausa.', 6000);
      f.fase = 'pausa';
    } else {
      window.pc.notificar('Pausa terminada', 'Bora para mais um ciclo de foco.');
      aviso('Pausa terminada.', 6000);
      f.fase = 'foco';
    }
    f.restanteSeg = duracao(f.fase);
  }
  function alternarFoco() {
    const f = estado.foco;
    if (f.rodando) {
      clearInterval(focoTimer);
      f.rodando = false;
    } else {
      f.rodando = true;
      focoFim = Date.now() + f.restanteSeg * 1000;
      focoTimer = setInterval(tickFoco, 1000);
    }
    renderFoco();
    renderPilula();
  }
  function reiniciarFoco() {
    clearInterval(focoTimer);
    Object.assign(estado.foco, { rodando: false, fase: 'foco', restanteSeg: duracao('foco') });
    renderFoco();
    renderPilula();
  }
  /* Editar o tempo vale na hora para a fase atual e conserva o que já passou. Se o novo tempo
     for menor que o já decorrido, sobra 1 minuto: encurtar não encerra o ciclo sem querer. */
  function alterarMinutos(input) {
    const fase = input.dataset.fase;
    const v = Number(input.value);
    if (!minutosValido(fase, v)) {
      input.value = minutos[fase];
      aviso(`Use de ${MINUTOS_LIMITE[fase][0]} a ${MINUTOS_LIMITE[fase][1]} minutos.`);
      return;
    }
    if (v === minutos[fase]) return;
    const f = estado.foco;
    const antes = duracao(fase);
    minutos[fase] = v;
    try { localStorage.setItem('foco-minutos', JSON.stringify(minutos)); } catch (e) { /* sem armazenamento: vale até fechar */ }
    if (f.fase === fase) {
      const passado = antes - f.restanteSeg;
      f.restanteSeg = passado > 0 ? Math.max(duracao(fase) - passado, 60) : duracao(fase);
      if (f.rodando) focoFim = Date.now() + f.restanteSeg * 1000;
    }
    renderFoco();
    renderPilula();
  }
  document.querySelectorAll('.foco-minutos input').forEach((input) => {
    input.addEventListener('change', () => alterarMinutos(input));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
  });
  document.querySelectorAll('[data-foco="alternar"]').forEach(b => b.addEventListener('click', alternarFoco));
  document.querySelectorAll('[data-foco="reiniciar"]').forEach(b => b.addEventListener('click', reiniciarFoco));

  /* ===== Recolhido no topo (arrastar para cima) ===== */
  window.pc.aoMudarModo((modo, lado) => {
    document.body.classList.toggle('modo-recolhido', modo === 'recolhido');
    $('pilula').hidden = modo !== 'recolhido';
    $('pilula').className = 'pilula' + (lado === 'esquerda' || lado === 'direita' ? ` is-lateral is-${lado}` : '');
    if (modo === 'recolhido') { fecharMenu(); renderPilula(); }
  });
  /* Quem move a janela é o processo principal, seguindo o cursor. Só a soltura vem daqui, e a
     captura do ponteiro é apenas um reforço: o navegador às vezes a perde com o botão ainda
     apertado, e isso não encerra o arraste, porque a janela continua embaixo do cursor. */
  function recapturar(el, pointerId) {
    try {
      el.setPointerCapture(pointerId);
    } catch (e) {
      /* O ponteiro já não existe: a soltura chega por pointerup ou pointermove sem botão. */
    }
  }

  /* Pílula do topo arrasta para os lados e a aba lateral, para cima e para baixo; clicar
     (sem arrastar) traz o painel de volta. */
  const pilula = $('pilula');
  let pilulaArraste = null;
  pilula.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    pilulaArraste = { x: e.screenX, y: e.screenY, moveu: false };
    pilula.setPointerCapture(e.pointerId);
    window.pc.arrasteInicio();
  });
  pilula.addEventListener('pointermove', (e) => {
    if (!pilulaArraste) return;
    if (e.buttons === 0) { pilulaArraste.moveu = true; soltarPilula(); return; }
    if (Math.abs(e.screenX - pilulaArraste.x) > 4 || Math.abs(e.screenY - pilulaArraste.y) > 4) pilulaArraste.moveu = true;
    if (pilulaArraste.moveu) pilula.classList.add('arrastando');
  });
  const soltarPilula = () => {
    if (!pilulaArraste) return;
    const moveu = pilulaArraste.moveu;
    pilulaArraste = null;
    pilula.classList.remove('arrastando');
    window.pc.arrasteFim();
    if (!moveu) window.pc.expandir();
  };
  pilula.addEventListener('pointerup', soltarPilula);
  pilula.addEventListener('pointercancel', () => { if (pilulaArraste) { pilulaArraste.moveu = true; soltarPilula(); } });
  pilula.addEventListener('lostpointercapture', (e) => {
    if (pilulaArraste) recapturar(pilula, e.pointerId);
  });
  /* Teclado (Enter/Espaço) também abre. */
  pilula.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); window.pc.expandir(); } });

  /* Arraste pelo fundo do painel (botões, campos e diálogos continuam clicáveis).
     O principal move a janela seguindo o cursor; encostou na borda de cima, aparece
     "Solte para recolher" e, ao soltar, o painel vira a pílula do topo. */
  const painel = $('painel');
  const INTERATIVO = 'button, input, label, a, .menu, .dialogo';
  let arrastando = false;
  /* Clique duplo na faixa de cima (data e hora) recolhe o painel na pílula do topo.
     Detectado aqui porque, com o arraste segurando o ponteiro, o 'dblclick' não chega. */
  let ultimoToqueTopo = { t: 0, x: 0, y: 0 };
  painel.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest(INTERATIVO)) return;
    if (e.target.closest('.topo')) {
      const agora = Date.now();
      const perto = Math.abs(e.screenX - ultimoToqueTopo.x) < 6 && Math.abs(e.screenY - ultimoToqueTopo.y) < 6;
      if (agora - ultimoToqueTopo.t < 400 && perto) {
        ultimoToqueTopo.t = 0;
        window.pc.recolher();
        return;
      }
      ultimoToqueTopo = { t: agora, x: e.screenX, y: e.screenY };
    }
    arrastando = true;
    painel.setPointerCapture(e.pointerId);
    painel.classList.add('arrastando');
    window.pc.arrasteInicio();
  });
  painel.addEventListener('pointermove', (e) => {
    if (!arrastando) return;
    /* Botão solto sem o aviso chegar. */
    if (e.buttons === 0) soltar();
  });
  const soltar = () => {
    if (!arrastando) return;
    arrastando = false;
    painel.classList.remove('arrastando');
    window.pc.arrasteFim();
  };
  painel.addEventListener('pointerup', soltar);
  painel.addEventListener('pointercancel', soltar);
  painel.addEventListener('lostpointercapture', (e) => { if (arrastando) recapturar(painel, e.pointerId); });
  window.pc.aoChegarNaBorda((sim) => $('dicaBorda').classList.toggle('mostrar', sim));
  /* ===== Menu "…" ===== */
  const menu = $('menu');
  const btnMenu = $('btnMenu');
  function fecharMenu() { menu.hidden = true; btnMenu.setAttribute('aria-expanded', 'false'); }
  btnMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    btnMenu.setAttribute('aria-expanded', String(!menu.hidden));
  });
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) fecharMenu(); });
  menu.addEventListener('click', (e) => {
    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    fecharMenu();
    if (acao === 'recolher') window.pc.recolher('topo');
    if (acao === 'recolher-lateral') window.pc.recolher('lateral');
    if (acao === 'ocultar') window.pc.ocultar();
    if (acao === 'sair') window.pc.sair();
  });

  /* Esc fecha o diálogo/menu; sem nada aberto, oculta o painel. */
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!dlg.el.hidden) $('dlgCancelar').click();
    else if (!menu.hidden) fecharMenu();
    else window.pc.ocultar();
  });

  /* ===== Configurações ===== */
  function atalhoLegivel(a) {
    return (a || '').replace('Control', 'Ctrl').replace('Super', 'Win').replace('Space', 'Espaço').replace(/\+/g, ' + ');
  }
  let atalhoEscolhido = '';
  function renderConfig(atalhoAtivo, cfg) {
    atalhoEscolhido = cfg.shortcut;
    $('cfgAtalho').value = atalhoLegivel(cfg.shortcut);
    $('cfgAtalho').title = atalhoAtivo ? 'Clique e aperte a combinação de teclas. Esc cancela.' : 'Não registrado: em uso por outro programa. Escolha outro.';
    $('cfgPorta').value = cfg.port;
    $('cfgLimite').value = cfg.dailyTokenLimit;
    $('cfgLargura').value = cfg.panel.width;
    $('cfgAltura').value = cfg.panel.height;
    $('menuAtalho').textContent = atalhoAtivo ? atalhoLegivel(atalhoAtivo) : '';
  }

  /* Escolha do atalho: clique no campo e aperte a combinação. */
  const TECLAS = { Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert', Delete: 'Delete' };
  function teclaDoEvento(e) {
    if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3);
    if (/^Digit[0-9]$/.test(e.code)) return e.code.slice(5);
    if (/^F([1-9]|1[0-9]|2[0-4])$/.test(e.code)) return e.code;
    return TECLAS[e.code] || null;
  }
  const campoAtalho = $('cfgAtalho');
  campoAtalho.addEventListener('focus', () => {
    window.pc.pausarAtalho();
    campoAtalho.classList.add('capturando');
    campoAtalho.value = 'Aperte as teclas…';
  });
  campoAtalho.addEventListener('blur', () => {
    window.pc.retomarAtalho();
    campoAtalho.classList.remove('capturando');
    campoAtalho.value = atalhoLegivel(atalhoEscolhido);
  });
  campoAtalho.addEventListener('keydown', (e) => {
    /* Tab segue para o próximo campo; Esc só cancela, sem esconder o painel. */
    if (e.key === 'Tab') return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') { campoAtalho.blur(); return; }
    const tecla = teclaDoEvento(e);
    if (!tecla) return;
    const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean);
    /* Só Shift + letra atrapalharia a digitação em todos os programas. */
    const semForca = !e.ctrlKey && !e.altKey && !e.metaKey;
    if (semForca && !/^F\d+$/.test(tecla)) { aviso('Use Ctrl, Alt ou Win na combinação.'); return; }
    atalhoEscolhido = [...mods, tecla].join('+');
    campoAtalho.blur();
  });

  $('formConfig').addEventListener('submit', async (e) => {
    e.preventDefault();
    const num = (id) => Number($(id).value);
    const r = await window.pc.salvarConfig({
      shortcut: atalhoEscolhido,
      port: num('cfgPorta'),
      dailyTokenLimit: num('cfgLimite'),
      panel: { width: num('cfgLargura'), height: num('cfgAltura') }
    });
    if (!r.ok) { aviso(r.erro, 5000); return; }
    renderConfig(r.atalho, r.cfg);
    aviso('Configurações salvas.');
  });
  $('cfgAbrirPasta').addEventListener('click', () => window.pc.abrirPastaDados());

  /* ===== Início ===== */
  async function iniciar() {
    agendarRelogio();
    estado.foco.ciclosHoje = lerCiclos();
    try {
      const [info, cfg] = await Promise.all([window.pc.info(), window.pc.config()]);
      estado.powerReal = cfg.powerReal === true;
      renderConfig(info.atalho, cfg);
      focoCurto = info.focoCurto === true;
      if (info.mock && window.DADOS_EXEMPLO) {
        $('seloMock').hidden = false;
        modoExemplo = true;
        Object.assign(estado.claude, window.DADOS_EXEMPLO.claude);
        Object.assign(estado.musica, window.DADOS_EXEMPLO.musica);
        Object.assign(estado.foco, window.DADOS_EXEMPLO.foco);
      }
      estado.foco.restanteSeg = duracao('foco');
      $('focoMinutos').value = minutos.foco;
      $('pausaMinutos').value = minutos.pausa;
      /* No teste com --foco-curto os tempos são fixos em segundos. */
      $('focoMinutos').disabled = $('pausaMinutos').disabled = focoCurto;
      if (!info.mock) {
        estado.musica = await window.pc.musica();
        receberClaude(await window.pc.claude());
      }
      if (!info.atalho) aviso('O atalho não foi registrado — use o ícone da bandeja.');
    } catch (e) {
      window.pc.log('erro', 'Falha ao iniciar a interface: ' + e.message);
    }
    renderModoEnergia();
    renderTudo();
  }
  iniciar();
})();
