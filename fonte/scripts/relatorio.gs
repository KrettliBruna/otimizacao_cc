/* =====================================================================
   RELATÓRIO DA VASSOURA — Cifra Club
   Vale igual para Microaula (shorts) e Youtube CIFRA (horizontal).

   A ordem:
   1) GITHUB primeiro e com poder de decidir.
      DONE ✅ ou PUBLICADO 📲 no cartão da AULA = o bruto pode apagar.
   2) YOUTUBE depois, cruzando: confirma o que o quadro liberou e decide
      sozinho o que o quadro não cobre.
   3) A VOLTA: parte do vídeo e pergunta de qual diária ele é.

   TRAVAS (decididas com a Bru em 12/11/2026):
   - WORKOUT nunca libera. Vai para o site, nada publicado ainda.
     Reconhece "Workout <nome>" na linha e "Workout" / "workouts:" como
     cabeçalho, valendo para tudo abaixo. Basta um: a diária inteira
     trava, porque o bruto é um arquivo só.
   - Só o cartão da AULA conta. [THUMB], [MIX], [REELS], [TRECHO],
     [SHORTS], [SOCIAL MEDIA], Vocal, Timbre e companhia carregam o nome
     da aula mas são outro vídeo — ficam barrados.
   - (Completa), (Simplificada) e (Versão Única) são aulas diferentes,
     tanto no quadro quanto no canal. Uma nunca libera a outra.

   A planilha só serve para você marcar "Offload Excluido = SIM".
   Este script NUNCA escreve nessa coluna nem em nenhuma aba sua.
   Ele só escreve na aba "Relatório", que é dele.
   ===================================================================== */

var ABA_REL = 'Relatório';
var DIAS_FOLGA = 2;                /* fuso: a publicação pode constar 1-2 dias antes */
var LIBERA = /done|publicado/i;    /* os status do quadro que liberam o bruto */
var BLOQUEIO = /workout/i;         /* nomes que nunca liberam, venha o que vier */
var CABECALHO_W = /^\s*workouts?\s*:?\s*$/i;   /* linha só com "Workout" ou "workouts:" */

/* As abas que a vassoura confere. O nome na planilha já mudou uma vez
   ("Youtube CIFRA" virou "Youtube"), e o script conferiu só metade das
   diárias sem reclamar. Agora: aceita os dois nomes, ignora acento,
   maiúscula e espaço sobrando — e se não achar nenhum, PARA COM ERRO.
   Lista vazia em silêncio nunca mais.                                 */
var ABAS_VASSOURA = [
  { nome: 'Microaula', procura: ['Microaula'] },
  { nome: 'Youtube',   procura: ['Youtube', 'Youtube CIFRA'] }
];

/* ------------------------------------------------------------------ */

function montarRelatorio(){
  var pl = SpreadsheetApp.openById(ID_OFFLOAD);
  var cat = lerCatalogo(pl);
  var quadro = lerQuadro(pl);
  var diarias = [];

  ABAS_VASSOURA.forEach(function(t){
    lerDiarias(pl, t).forEach(function(d){
      if(d.excluido) return;
      d.aba = t.nome;
      d.itens = d.aulas.map(function(a, ix){
        return primeiraPassada(a, d, cat, quadro, t.nome, d.ehW[ix]);
      });
      repartir(d);
      diarias.push(d);
    });
  });

  var conflitos = segundaPassada(diarias);

  var porQuadro = 0, porCanal = 0, travadas = 0;
  var linhas = diarias.map(function(d){
    var ok    = d.itens.filter(function(i){ return i.s === 'ok'; });
    var duv   = d.itens.filter(function(i){ return i.s === 'duvida'; });
    var falta = d.itens.filter(function(i){ return i.s === 'falta'; });
    var trava = d.itens.filter(function(i){ return i.s === 'trava'; });
    ok.forEach(function(i){ if(i.porQuadro) porQuadro++; else porCanal++; });
    if(trava.length) travadas++;

    var veredito;
    if(trava.length) veredito = 'NAO APAGAR (workout)';
    else if(!d.quando) veredito = 'segurar (data incerta)';
    else veredito = (d.itens.length && !duv.length && !falta.length) ? 'PODE APAGAR' : 'segurar';

    /* o que vai para a coluna na aba dela */
    d.rotulo = trava.length ? 'travado — workout'
             : (veredito === 'PODE APAGAR' ? 'PODE APAGAR' : 'revisar');
    d.cor    = trava.length ? VERMELHO : (veredito === 'PODE APAGAR' ? VERDE : AMARELO);
    d.nota   = montarNota(ok, duv, falta, trava);

    return [ d.aba, d.linha, d.texto, d.instrutor, d.itens.length, ok.length, veredito,
      falta.map(function(i){ return i.a + marcaDe(i); }).join('\n'),
      trava.concat(duv).map(function(i){ return i.a + marcaDe(i) + '\n      ' + i.c; }).join('\n'),
      ok.map(function(i){ return i.a + marcaDe(i) + '\n      ' + i.q; }).join('\n') ];
  });

  escreverRelatorio(pl, linhas);
  ABAS_VASSOURA.forEach(function(t){
    marcarNaAba(pl, t, diarias.filter(function(d){ return d.aba === t.nome; }));
  });

  var liberadas = linhas.filter(function(l){ return l[6] === 'PODE APAGAR'; }).length;
  return avisoRelatorio(linhas.length + ' diárias conferidas. ' + liberadas + ' podem apagar.   ' +
    '(aulas liberadas: ' + porQuadro + ' pelo quadro, ' + porCanal + ' pelo canal' +
    (travadas  ? '; ' + travadas  + ' diárias travadas por workout' : '') +
    (conflitos ? '; ' + conflitos + ' caíram na volta' : '') + ')');
}

function marcaDe(i){
  if(!i.marca) return '';
  var t = '   [quadro: ' + i.marca;
  if(i.cartao && normalFino(i.cartao) !== normalFino(i.a)) t += ' — cartão "' + i.cartao + '"';
  return t + ']';
}

/* ---- 1ª passada: quadro manda, canal confere ----------------------- */

function primeiraPassada(aula, d, cat, quadro, aba, ehWorkout){
  var item = { a: aula, marca: '', cartao: '', porQuadro: false,
               fortes: [], fracos: [], depois: [], escolhido: null };

  /* ---------- TRAVA: workout não sai do lugar ----------
     Vale pela CÉLULA inteira, não só pela linha. A diária pode trazer
     "Workout" ou "workouts:" como cabeçalho e as aulas logo abaixo sem a
     palavra: são todas workout, e o bruto é o mesmo arquivo.           */
  if(d.travada){
    item.s = 'trava';
    item.c = ehWorkout
      ? 'é workout — vai para o site e ainda não foi publicado; não apagar o bruto'
      : 'a diária tem workout em outra linha; o bruto é um arquivo só, não apagar';
    return item;
  }

  /* ---------- GITHUB ---------- */
  var cards = acharCartoes(aula, quadro, aba);
  if(cards.length){
    var vistos = {}, ordem = [];
    cards.forEach(function(c){
      if(!vistos[c.status]){ vistos[c.status] = 1; ordem.push(c.status); }
    });
    item.marca = ordem.join(' / ');
    item.cartao = cards[0].titulo;
    /* regra da Bru: se QUALQUER cartão da aula está em DONE ou PUBLICADO,
       o export final existe e o bruto não importa mais.                  */
    item.porQuadro = cards.some(function(c){ return LIBERA.test(c.status); });
  }

  /* ---------- YOUTUBE ---------- */
  var p = aula.split(/\s+[-–]\s+/);
  var musica = p[0] || aula, artista = p.slice(1).join(' ') || '';
  var nm = normal(musica), na = normal(artista);
  var km = Object.keys(conjunto(musica)), ka = Object.keys(conjunto(artista));

  if(!km.length){
    if(item.porQuadro) return item;
    item.s = 'duvida'; item.c = 'nome curto demais para comparar'; return item;
  }

  var ja = {}, candidatos = [];
  km.concat(ka).forEach(function(t){
    (cat.indice[t] || []).forEach(function(it){
      var ch = chaveVideo(it);
      if(!ja[ch]){ ja[ch] = 1; candidatos.push(it); }
    });
  });

  var vAula = versaoDe(aula);
  candidatos.forEach(function(it){
    var temM = it.n.indexOf(nm) >= 0 || km.every(function(w){ return it.k[w]; });
    var temA = !na || it.n.indexOf(na) >= 0 || (ka.length && ka.some(function(w){ return it.k[w]; }));
    /* versão diferente é outra aula: a Completa não libera a Simplificada */
    var versaoBate = !(vAula && it.v && vAula !== it.v);
    if(temM && temA && versaoBate) item.fortes.push(it);
    else if(temM) item.fracos.push(it);
  });
  item.fortes.sort(function(a, b){ return a.data - b.data; });

  if(!d.quando){
    if(item.porQuadro) return item;
    item.s = 'duvida';
    item.c = item.fortes.length
      ? ('achei "' + item.fortes[0].titulo + '" mas a data da diária é incerta')
      : 'data da diária incerta';
    return item;
  }

  var limite = new Date(d.quando.getTime() - DIAS_FOLGA * 86400000);
  item.depois = item.fortes.filter(function(it){ return it.data >= limite; });
  return item;
}

/* acha o cartão da AULA no quadro — nunca o da thumb, do mix, do reels */
function acharCartoes(aula, quadro, aba){
  var micro = (aba === 'Microaula');
  var exato = (quadro.porNome[normalFino(aula)] || [])
                .filter(function(c){ return c.micro === micro; });
  if(exato.length) return exato;

  /* sem casamento exato: tenta pelo nome da música, mas só aceita quando
     o que sobra de diferença são palavras de versão (Completa, Base…).
     "Creep" casa com "Creep - Radiohead (Completa)";
     "Creep - Nirvana" e "exportar audio: Creep" não casam.             */
  var meu = conjuntoFino(aula);
  var base = (quadro.porMusica[normalFino(aula.split(/\s+[-–]\s+/)[0] || '')] || [])
               .filter(function(c){ return c.micro === micro; });
  var certos = base.filter(function(c){ return casaCartao(meu, c.set); });
  if(certos.length) return certos;

  /* A planilha às vezes escreve menos que o cartão: "Timbre Mr. Crowley"
     contra "Timbre: Mr. Crowley - Ozzy Osbourne". Aceito quando TUDO que a
     planilha escreveu está no cartão e existe UM candidato só. Com dois
     ("Creep - Radiohead" e "Creep - Nirvana") é ambíguo e não casa.    */
  var dentro = base.filter(function(c){ return contidoEm(meu, c.set); });
  return dentro.length === 1 ? dentro : [];
}

function contidoEm(menor, maior){
  var k, n = 0;
  for(k in menor){ if(!maior[k]) return false; n++; }
  return n > 0;
}

function casaCartao(a, b){ return soVersoes(a, b) || soVersoes(b, a); }
/* todas as palavras de "menor" estão em "maior", e o que sobra em "maior"
   são só palavras de versão                                            */
function soVersoes(menor, maior){
  var k;
  for(k in menor){ if(!maior[k]) return false; }
  for(k in maior){ if(!menor[k] && !VERSOES[k]) return false; }
  return true;
}

/* ---- repartição: duas aulas nunca ficam com o mesmo vídeo ---------- */

function repartir(d){
  var tomados = {};

  /* quem o quadro liberou já está decidido; aqui ele só reserva o vídeo
     dele, para que outra aula da mesma diária não se apoie no mesmo.  */
  d.itens.forEach(function(i){
    if(!i.porQuadro || i.s === 'trava') return;
    i.s = 'ok';
    i.q = 'quadro: ' + i.marca;
    var livre = (i.depois || []).filter(function(it){ return !tomados[chaveVideo(it)]; });
    if(livre.length){
      i.escolhido = livre[0];
      tomados[chaveVideo(livre[0])] = 1;
      i.q += '   canal confirma: ' + dia(livre[0].data);
    } else if(i.fortes.length){
      i.q += '   (no canal só achei publicação de ' + dia(i.fortes[i.fortes.length-1].data) + ')';
    } else {
      i.q += '   (o canal não confirma — o quadro basta)';
    }
  });

  d.itens.forEach(function(i){
    if(i.s) return;
    var livre = (i.depois || []).filter(function(it){ return !tomados[chaveVideo(it)]; });
    if(livre.length){
      i.escolhido = livre[0];
      tomados[chaveVideo(livre[0])] = 1;
      i.s = 'ok';
      i.q = 'canal: ' + livre[0].titulo + '   ' + dia(livre[0].data);
      return;
    }
    if((i.depois || []).length){
      i.s = 'duvida';
      i.c = 'o vídeo "' + i.depois[0].titulo + '" já foi casado com outra aula desta mesma diária';
      return;
    }
    if(i.fortes.length){
      i.s = 'duvida';
      i.c = 'só achei publicação ANTES da gravação (' + dia(i.fortes[i.fortes.length-1].data) +
            ') — provável aula antiga, não esta';
      return;
    }
    if(i.fracos.length){
      i.s = 'duvida';
      i.c = 'talvez seja: ' + i.fracos[0].titulo;
      return;
    }
    if(i.marca){
      i.s = 'duvida';
      i.c = 'o quadro diz ' + i.marca + ' e o canal não confirma';
      return;
    }
    i.s = 'falta';
  });
}

/* ---- 2ª passada: a volta ------------------------------------------- */

/* Refaz o caminho do outro lado: parte do vídeo e pergunta de qual
   diária ele é. Quem foi liberado pelo quadro não cai aqui — o veredito
   dele não depende do vídeo — mas a outra diária que disputava, sim.  */
function segundaPassada(diarias){
  var donos = {}, caidas = 0;

  diarias.forEach(function(d){
    d.itens.forEach(function(i){
      if(i.s !== 'ok' || !i.escolhido) return;
      var ch = chaveVideo(i.escolhido);
      (donos[ch] = donos[ch] || []).push({ d: d, i: i });
    });
  });

  for(var ch in donos){
    var lista = donos[ch];
    if(lista.length < 2) continue;
    var pub = lista[0].i.escolhido.data;

    var melhor = null, empate = false;
    var comQuadro = lista.filter(function(x){ return x.i.porQuadro; });
    if(comQuadro.length){
      melhor = comQuadro[0];
      empate = comQuadro.length > 1;   /* dois liberados pelo quadro: ambos ficam */
    } else {
      lista.filter(function(x){ return x.d.quando && x.d.quando <= pub; })
           .forEach(function(x){
        if(!melhor || x.d.quando > melhor.d.quando){ melhor = x; empate = false; }
        else if(x.d.quando.getTime() === melhor.d.quando.getTime()) empate = true;
      });
    }

    lista.forEach(function(x){
      if(x.i.porQuadro) return;                    /* o quadro já decidiu: não cai */
      if(melhor && !empate && x === melhor) return;
      var outras = lista.filter(function(y){ return y !== x; })
                        .map(function(y){ return y.d.texto; }).join(', ');
      x.i.s = 'duvida';
      x.i.c = 'na volta, o vídeo "' + x.i.escolhido.titulo + '" (' + dia(pub) +
              ') também foi reivindicado pela diária ' + outras + ' — confira qual é a desta';
      caidas++;
    });
  }
  return caidas;
}

/* ---- ler as abas -------------------------------------------------- */

/* Acha a linha de cabeçalho e as colunas pelo nome. Microaula e Youtube
   CIFRA têm formatos diferentes, então contar posição daria errado.   */
function colunasDa(aba, nome){
  var alto = Math.min(6, aba.getLastRow() || 1);
  var bloco = aba.getRange(1, 1, alto, aba.getLastColumn() || 1).getValues();
  for(var i = 0; i < bloco.length; i++){
    var mapa = {};
    bloco[i].forEach(function(c, j){ var k = normal(c); if(k) mapa[k] = j; });
    var achar = function(){
      for(var a = 0; a < arguments.length; a++){
        var alvo = arguments[a];
        for(var k in mapa) if(k.indexOf(alvo) >= 0) return mapa[k];
      }
      return -1;
    };
    var cAulas = achar('aulas gravadas', 'videos gravados');
    if(cAulas < 0) continue;
    return { linha: i + 1,
             data: achar('data de gravacao', 'data gravacao', 'gravacao'),
             inst: achar('instrutor', 'convidado'),
             aulas: cAulas,
             exc: achar('offload excluido', 'offload') };
  }
  throw new Error('não achei a coluna "Aulas Gravadas" na aba ' + nome);
}

/* "Só Fé - Grelo (Completa e simplificada)" é UMA linha com DUAS aulas.
   Desdobra, para que cada uma exija o seu próprio vídeo.              */
function desdobrar(texto){
  var re = /\(?\s*(completa)\s+e\s+(simplificada)\s*\)?|\(?\s*(simplificada)\s+e\s+(completa)\s*\)?/i;
  if(!re.test(texto)) return [texto];
  return [ texto.replace(re, '(Completa)'), texto.replace(re, '(Simplificada)') ];
}

/* Acha a aba por qualquer um dos nomes aceitos, sem ligar para acento,
   maiúscula ou espaço sobrando. Não achou: para com erro e diz quais
   abas existem — em vez de devolver lista vazia e fingir que conferiu. */
function abaDe(pl, procura){
  var todas = pl.getSheets();
  for(var n = 0; n < procura.length; n++){
    var alvo = normal(procura[n]);
    for(var i = 0; i < todas.length; i++)
      if(normal(todas[i].getName()) === alvo) return todas[i];
  }
  throw new Error('não achei a aba "' + procura[0] + '" na planilha. As abas que existem são: ' +
    todas.map(function(s){ return '"' + s.getName() + '"'; }).join(', ') +
    '. Se a aba mudou de nome, me avise antes de rodar: eu não confiro o que não acho.');
}

function lerDiarias(pl, t){
  var aba = abaDe(pl, t.procura);
  var nome = aba.getName();
  var ult = aba.getLastRow();
  if(ult < 2) throw new Error('a aba "' + nome + '" está vazia');

  var c = colunasDa(aba, nome);
  if(c.data < 0 || c.exc < 0)
    throw new Error('faltou a coluna de data ou de offload excluído na aba ' + nome);

  var g = aba.getRange(1, 1, ult, aba.getLastColumn()).getValues();
  var cruas = [];

  for(var i = c.linha; i < g.length; i++){
    var bruta = String(g[i][c.aulas] == null ? '' : g[i][c.aulas]);
    var aulas = [], ehW = [], emWorkout = false, temW = false;
    bruta.split(/\r?\n|\s*\/\/\s*/).forEach(function(s){
      s = s.trim();
      if(!s) return;
      /* "Workout" ou "workouts:" sozinho é cabeçalho: tudo abaixo é workout */
      if(CABECALHO_W.test(s)){ emWorkout = true; temW = true; return; }
      var w = emWorkout || BLOQUEIO.test(s);
      if(w) temW = true;
      desdobrar(s).forEach(function(x){ aulas.push(x); ehW.push(w); });
    });
    if(!aulas.length) continue;

    cruas.push({ linha: i + 1, cel: g[i][c.data], quando: null, texto: '',
                 instrutor: String(g[i][c.inst] || '').trim(),
                 aulas: aulas, ehW: ehW,
                 travada: temW,   /* workout em qualquer linha trava a diária toda */
                 excluido: String(g[i][c.exc] || '').trim().toUpperCase() === 'SIM' });
  }

  resolverDatas(cruas);
  return cruas.filter(function(r){ return r.texto; });
}

/* "08/04 e 09/04" é uma diária só, partida em dois dias — decisão da Bru.
   Vale o ÚLTIMO dia, que é o fim da gravação: assim a publicação precisa
   ser posterior ao dia em que a última aula foi feita.
   O ano quase nunca está escrito nessas células, então vem da linha mais
   próxima que tem data de verdade, e o relatório mostra como ficou lido
   ("08/04 e 09/04 → 09/04/2024") para você poder desconfiar.          */
function resolverDatas(linhas){
  var anos = linhas.map(function(r){
    return (r.cel instanceof Date) ? r.cel.getFullYear() : 0; });

  linhas.forEach(function(r, ix){
    if(r.cel instanceof Date){
      r.quando = new Date(r.cel.getFullYear(), r.cel.getMonth(), r.cel.getDate());
      r.texto = dia(r.quando);
      return;
    }
    var bruto = String(r.cel == null ? '' : r.cel).trim();
    r.texto = bruto;
    if(!bruto) return;

    var pedacos = bruto.match(/\d{1,2}\s*\/\s*\d{1,2}(?:\s*\/\s*\d{2,4})?/g);
    if(!pedacos || !pedacos.length) return;
    var p = pedacos[pedacos.length - 1].match(/(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{2,4}))?/);
    var d = +p[1], m = +p[2], a = p[3] ? +p[3] : anoVizinho(anos, ix);
    if(a && a < 100) a += 2000;
    if(!a || !d || !m || m > 12 || d > 31) return;   /* não deu: segue incerta */

    r.quando = new Date(a, m - 1, d);
    /* só mostro a leitura quando precisei interpretar: ou tinha mais de
       uma data na célula, ou o ano não estava escrito e eu adivinhei.  */
    r.texto = (pedacos.length > 1 || !p[3]) ? (bruto + ' → ' + dia(r.quando)) : bruto;
  });
}

function anoVizinho(anos, ix){
  for(var i = ix - 1; i >= 0; i--) if(anos[i]) return anos[i];
  for(var j = ix + 1; j < anos.length; j++) if(anos[j]) return anos[j];
  return 0;
}

function lerCatalogo(pl){
  var aba = pl.getSheetByName('Catálogo YouTube');
  if(!aba) throw new Error('rode o atualizarCatalogo primeiro');
  var ult = aba.getLastRow();
  if(ult < 2) throw new Error('o catálogo está vazio');
  var g = aba.getRange(2, 1, ult - 1, 5).getValues();
  var indice = {}, quantos = 0;
  g.forEach(function(l){
    var dt = paraData(l[2]);
    if(!l[1] || !dt) return;
    var it = { titulo: String(l[1]), data: dt, tipo: String(l[4] || ''),
               n: normal(l[1]), k: conjunto(l[1]), v: versaoDe(l[1]) };
    quantos++;
    for(var t in it.k){ (indice[t] = indice[t] || []).push(it); }
  });
  if(!quantos) throw new Error('o catálogo não tem datas válidas');
  return { indice: indice, quantos: quantos };
}

/* ---- o quadro: só o cartão da AULA entra -------------------------- */

var MARCA_MICRO  = /^\s*\[\s*MICROAULA\s*\]\s*/i;
/* Timbre e Vocal NÃO entram aqui: às vezes a aula da planilha é o próprio
   timbre ("O timbre do Slash..."), e aí o cartão é dela mesmo. Esses
   ficam com o nome inteiro, então só casam quando a planilha também
   escreve a palavra — nunca liberam a aula comum de mesmo nome.      */
var BARRA_PREFIXO = /^\s*(short|shorts|mix|thumb|workout|workouts|backing\s*track|bt|trecho|edit|narrado|reels)\s*:/i;
var PIPE_QUE_VALE = /^\s*(vocal|timbre)\s*\|/i;

function lerQuadro(pl){
  var mapa = { porNome: {}, porMusica: {} };
  var aba = pl.getSheetByName('Quadro GitHub');
  if(!aba) return mapa;
  var ult = aba.getLastRow();
  if(ult < 2) return mapa;

  var cab = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  var cT = cab.indexOf('Title'), cS = cab.indexOf('Status');
  if(cT < 0) cT = cab.indexOf('titulo');
  if(cT < 0 || cS < 0) return mapa;

  aba.getRange(2, 1, ult - 1, aba.getLastColumn()).getValues().forEach(function(l){
    var bruto = String(l[cT] || '').trim();
    if(!bruto) return;

    var micro = false, titulo = bruto;
    if(MARCA_MICRO.test(bruto)){
      micro = true;
      titulo = bruto.replace(MARCA_MICRO, '').trim();
    } else if(/^\s*\[/.test(bruto)) return;          /* [THUMB] [MIX] [REELS] ... */
      else if(bruto.indexOf('|') >= 0 && !PIPE_QUE_VALE.test(bruto)) return;  /* MIX | , THUMB | */
      else if(BARRA_PREFIXO.test(bruto)) return;     /* Short: Mix: Thumb: ... */
    if(!titulo) return;
    if(BLOQUEIO.test(titulo)) return;                /* workout nunca libera */

    var c = { titulo: titulo, micro: micro, status: String(l[cS] || '').trim(),
              set: conjuntoFino(titulo) };
    var kN = normalFino(titulo);
    var kM = normalFino(titulo.split(/\s+[-–]\s+/)[0] || '');
    if(kN){ (mapa.porNome[kN] = mapa.porNome[kN] || []).push(c); }
    if(kM){ (mapa.porMusica[kM] = mapa.porMusica[kM] || []).push(c); }
  });
  return mapa;
}

/* ---- a coluna na aba de trabalho ---------------------------------- */

var COL_VASSOURA = 'Vassoura';
var VERDE    = '#b7e1cd';
var AMARELO  = '#fce8b2';
var VERMELHO = '#f4c7c3';
var BRANCO   = '#ffffff';

/* O motivo fica na nota da célula: passa o mouse e lê, sem poluir a aba. */
function montarNota(ok, duv, falta, trava){
  var p = [], n = 0;

  /* X = não publicada. A explicação vai embaixo, com hífen. */
  function naoPublicada(nome, porque){
    n++;
    return n + ') X ' + nome + '\n  - ' + porque;
  }

  trava.concat(duv).forEach(function(i){ p.push(naoPublicada(i.a, i.c)); });
  falta.forEach(function(i){ p.push(naoPublicada(i.a, 'não achei no quadro nem no canal')); });

  /* ✓ = publicada. Embaixo vai a prova: onde achei e quando. */
  ok.forEach(function(i){
    n++;
    p.push(n + ') ✓ ' + i.a + '\n   ' + i.q);
  });

  return 'Vassoura de ' + dia(new Date()) + '\n\n' + p.join('\n');
}

/* Escreve UMA coluna, a dela, no fim da aba de trabalho. Acha pelo nome
   do cabeçalho, então não duplica a cada semana. Nenhuma outra coluna é
   tocada — nem a de aulas, nem a de offload excluído.                 */
function marcarNaAba(pl, t, diarias){
  var aba = abaDe(pl, t.procura);
  var c = colunasDa(aba, aba.getName());
  var ult = aba.getLastRow();
  if(ult <= c.linha) return;

  var cab = aba.getRange(c.linha, 1, 1, aba.getLastColumn()).getValues()[0];
  var col = 0;
  for(var i = 0; i < cab.length; i++)
    if(normal(cab[i]) === normal(COL_VASSOURA)){ col = i + 1; break; }
  if(!col){
    col = aba.getLastColumn() + 1;
    aba.getRange(c.linha, col).clearDataValidations()
       .setValue(COL_VASSOURA).setFontWeight('bold');
  }

  var quantas = ult - c.linha;
  var valores = [], cores = [], notas = [];
  for(var k = 0; k < quantas; k++){ valores.push(['']); cores.push([BRANCO]); notas.push(['']); }

  diarias.forEach(function(d){
    var ix = d.linha - c.linha - 1;
    if(ix < 0 || ix >= quantas) return;
    valores[ix][0] = d.rotulo;
    cores[ix][0]   = d.cor;
    notas[ix][0]   = d.nota;
  });

  var faixa = aba.getRange(c.linha + 1, col, quantas, 1);
  /* a validação de SIM/NAO das colunas vizinhas costuma vazar para esta,
     e aí o Sheets recusa "revisar". Limpo só na coluna dela.          */
  faixa.clearDataValidations();
  faixa.setValues(valores);
  faixa.setBackgrounds(cores);
  faixa.setNotes(notas);
  aba.setColumnWidth(col, 150);
}

/* ---- a aba do relatório ------------------------------------------- */

function escreverRelatorio(pl, linhas){
  var aba = pl.getSheetByName(ABA_REL) || pl.insertSheet(ABA_REL);
  var cab = ['aba', 'linha', 'data', 'instrutor', 'aulas', 'liberadas', 'veredito',
             'nao achei', 'travas e duvidas', 'liberadas — por quem'];
  aba.clear();
  aba.getRange(1, 1, 1, cab.length).setValues([cab]);
  if(linhas.length) aba.getRange(2, 1, linhas.length, cab.length).setValues(linhas);
  aba.setFrozenRows(1);
  aba.getRange(1, 1, aba.getMaxRows(), cab.length).setVerticalAlignment('top');
  /* a aba antiga tinha data na coluna B e o formato grudava: 21 virava
     "21/01/1900". Aqui o formato é dito na unha.                      */
  aba.getRange(2, 2, Math.max(linhas.length, 1), 1).setNumberFormat('0');
  aba.getRange(2, 5, Math.max(linhas.length, 1), 2).setNumberFormat('0');
  aba.getRange(2, 3, Math.max(linhas.length, 1), 1).setNumberFormat('@');
  aba.setColumnWidth(8, 300); aba.setColumnWidth(9, 460); aba.setColumnWidth(10, 420);
}

/* ---- ferramentas --------------------------------------------------- */

/* comparação com o CANAL: solta, ignora parênteses e palavra de versão */
var VAZIAS = {'the':1,'a':1,'o':1,'de':1,'do':1,'da':1,'e':1,'of':1,'in':1,'on':1,
  'my':1,'to':1,'and':1,'no':1,'na':1,'um':1,'uma':1,'feat':1,'solo':1,'base':1,
  'intro':1,'riff':1,'refrao':1,'fingerstyle':1,'versao':1,'acoustic':1,'nao':1,
  'version':1,'dedilhado':1,'completa':1,'simplificada':1,'como':1,'tocar':1,
  'sim':1,'violao':1,'guitarra':1,'shorts':1,'cifra':1,'club':1};

/* comparação com o QUADRO: fina, mantém (Completa) e (Simplificada) */
var FINAS = {'the':1,'a':1,'o':1,'de':1,'do':1,'da':1,'e':1,'of':1,'in':1,'on':1,
  'my':1,'to':1,'and':1,'no':1,'na':1,'um':1,'uma':1,'feat':1};
var VERSOES = {'completa':1,'simplificada':1,'unica':1,'versao':1,'base':1,'solo':1,
  'fingerstyle':1,'riff':1,'intro':1,'dedilhado':1,'refrao':1,'acoustic':1,'version':1};

function chaveVideo(it){ return it.titulo + '|' + it.data.getTime(); }

/* Qual versão da aula é esta. Serve para o canal: "X (Simplificada)" não
   pode ser liberada pelo vídeo "X (Completa)" — são duas aulas.        */
function versaoDe(txt){
  var n = normalFino(txt);
  if(/\bsimplificad/.test(n)) return 'simplificada';
  if(/\bcomplet/.test(n))     return 'completa';
  if(/\bunic/.test(n))        return 'unica';
  return '';
}

function normal(v){
  if(v instanceof Date) return '';
  return String(v == null ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}
function conjunto(v){
  var r = {};
  normal(v).split(' ').forEach(function(w){ if(w.length > 1 && !VAZIAS[w]) r[w] = 1; });
  return r;
}
function normalFino(v){
  if(v instanceof Date) return '';
  return String(v == null ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
function conjuntoFino(v){
  var r = {};
  normalFino(v).split(' ').forEach(function(w){ if(w.length > 1 && !FINAS[w]) r[w] = 1; });
  return r;
}
/* a data do catalogo vem como texto do YouTube: "2026-11-11T21:05:40Z" */
function paraData(v){
  if(v instanceof Date) return v;
  var m = String(v || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2]-1, +m[3]) : null;
}
function dia(d){
  function p(n){ return ('0' + n).slice(-2); }
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear();
}
function avisoRelatorio(texto){
  try{ SpreadsheetApp.getActiveSpreadsheet().toast(texto, 'Relatório', 10); }catch(e){}
  Logger.log(texto);
  return texto;
}
