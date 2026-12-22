/* =====================================================================
   LANÇAR DIÁRIA — Cifra Club
   ===================================================================== */

var ID_OFFLOAD = '1zoeCIjk6qYw149zHTO9wJsWf8j2wyMUHGFcNAf5OLbI';
var ID_SPRINT  = '1QHWa9pxEoXwgzIYCZNlHiNSPq8NTMNCQK51ekibKf0s';

/* ------------------------------------------------------------------ */

function doPost(e){
  var saida;
  try{ saida = lancar(JSON.parse(e.postData.contents)); }
  catch(erro){ saida = {ok:false, erro:String(erro && erro.message || erro)}; }
  return ContentService.createTextOutput(JSON.stringify(saida))
         .setMimeType(ContentService.MimeType.JSON);
}

/* Caminho reserva: o site abre esta página numa aba quando o envio
   direto não passa. Mesma coisa, só que você vê o resultado na tela. */
function doGet(e){
  if(!e || !e.parameter || !e.parameter.dados)
    return pagina('Lançar diária', 'Está tudo certo por aqui. Pode fechar.');
  var saida;
  try{
    var texto = Utilities.newBlob(Utilities.base64DecodeWebSafe(e.parameter.dados)).getDataAsString();
    saida = lancar(JSON.parse(texto));
  }catch(erro){ saida = {ok:false, erro:String(erro && erro.message || erro)}; }
  return pagina(saida.ok ? 'Lançado' : 'Não deu',
                saida.ok ? saida.recado : ('Deu problema: '+saida.erro));
}

/* O texto do erro carrega pedaços do que veio no pedido. Jogar isso
   direto no HTML deixaria montar uma página falsa hospedada no
   script.google.com — endereço que a equipe reconhece e confia.     */
function escapar(t){
  return String(t == null ? '' : t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function pagina(titulo, recado){
  return HtmlService.createHtmlOutput(
    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<div style="font:16px/1.5 -apple-system,system-ui,sans-serif;padding:28px;'+
    'background:#111;color:#eee;min-height:100vh">'+
    '<div style="font-size:22px;color:#f5a623;margin-bottom:10px">'+escapar(titulo)+'</div>'+
    '<div>'+escapar(recado)+'</div></div>');
}

/* ------------------------------------------------------------------ */

/* As abas que este endpoint pode tocar. O nome da aba vem de FORA, no
   próprio pedido — sem esta trava, quem achasse o link no GitHub
   escolheria em qual aba e em QUAL planilha escrever, inclusive no
   sprint, que não é desta equipe.
   A Offload tem lista fechada. O sprint vai por formato, porque a aba
   é o mês e muda sozinha — lista fixa ali quebraria em dezembro.
   As mensagens de erro não repetem o que veio de fora, de propósito:
   assim ninguém descobre os nomes das abas por tentativa e erro.    */
var ABAS_OFFLOAD_OK = ['Youtube', 'Microaula', 'Academy'];
var MES_SPRINT_OK = /^(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro) \d{2}$/;

function conferirAbas(d){
  var alvo = limpar(d.abaOffload);
  var vale = ABAS_OFFLOAD_OK.some(function(n){ return limpar(n) === alvo; });
  if(!vale) throw new Error('aba não permitida');
  if(d.abaSprint && !MES_SPRINT_OK.test(limpar(d.abaSprint)))
    throw new Error('aba do sprint fora do padrão');
}

function lancar(d){
  if(!d || !d.data) throw new Error('faltou a data da diária');
  conferirAbas(d);
  var aulas = (d.aulas||[]).map(function(a){ return String(a||'').trim(); })
                           .filter(function(a){ return a; });
  if(!aulas.length) throw new Error('nenhuma aula na lista');

  var naOffload = gravarOffload(d, aulas);
  /* sem mes do sprint o lancamento e so da offload — e o caso do insert */
  var noSprint  = d.abaSprint ? gravarSprint(d, aulas)
                              : {recado:'sprint: não entra', postas:0, repetidas:0};

  return {ok:true, offload:naOffload, sprint:noSprint,
          recado: naOffload.recado + ' · ' + noSprint.recado};
}

/* ---- offload: uma linha por diária, aulas juntas numa célula ------- */

function gravarOffload(d, aulas){
  var aba = abrir(ID_OFFLOAD, d.abaOffload);
  var cab = cabecalho(aba, 'gravacao');
  var cData  = coluna(cab, ['data de gravacao','data gravacao','data']);
  var cAulas = coluna(cab, ['aulas gravadas','videos gravados','aulas']);
  var cInst  = coluna(cab, ['instrutor','convidado']);
  var cEst   = coluna(cab, ['estudio']);
  if(!cData || !cAulas)
    throw new Error('não achei as colunas de data e de aulas na aba '+d.abaOffload);

  var data = dataDoTexto(d.data);
  var fuso = aba.getParent().getSpreadsheetTimeZone();
  var alvo = linhaDaData(aba, cab.linha, cData, data, fuso);

  if(alvo){                                   /* a diária do dia já existe */
    var cel = aba.getRange(alvo, cAulas);
    var tinha = String(cel.getValue()||'');
    var linhasLa = tinha ? tinha.split('\n') : [];
    var chaves = linhasLa.map(chaveAula);
    var novas = [], corrigidas = 0;
    aulas.forEach(function(a){
      var onde = chaves.indexOf(chaveAula(a));
      if(onde < 0){ linhasLa.push(a); chaves.push(chaveAula(a)); novas.push(a); return; }
      /* ja esta la, escrita de algum jeito: fica a mais completa das duas */
      var melhor = maisCompleta(linhasLa[onde], a);
      if(melhor !== linhasLa[onde]){ linhasLa[onde] = melhor; corrigidas++; }
    });
    if(!novas.length && !corrigidas)
      return {recado:'offload já estava em dia', linha:alvo, novas:0};
    cel.setValue(linhasLa.join('\n'));
    var partes = [];
    if(novas.length) partes.push(novas.length+' aula(s) somada(s) à diária do dia');
    if(corrigidas) partes.push(corrigidas+' nome(s) corrigido(s) para a forma completa');
    return {recado:'offload: '+partes.join(' e '), linha:alvo, novas:novas.length};
  }

  var linha = proximaLinha(aba, cab.linha, cData, cAulas);
  garantirLinhas(aba, linha);
  aba.getRange(linha, cData).setValue(data).setNumberFormat('dd/mm/yyyy');
  aba.getRange(linha, cAulas).setValue(aulas.join('\n'));
  if(cInst && d.instrutor) aba.getRange(linha, cInst).setValue(d.instrutor);
  if(cEst  && d.estudio)   aba.getRange(linha, cEst ).setValue(d.estudio);
  return {recado:'offload: diária nova na linha '+linha, linha:linha, novas:aulas.length};
}

/* ---- sprint: uma linha por aula, na aba do mês -------------------- */

function gravarSprint(d, aulas){
  var aba = abaDoSprint(d.abaSprint);
  var cab = cabecalhoOuHerdar(aba, 'produto', ['produto','tarefa','status']);
  var cProd = coluna(cab, ['produto']);
  var cCanal= coluna(cab, ['canal']);
  var cTipo = coluna(cab, ['tipo']);
  var cInst = coluna(cab, ['instrutor']);
  var cTar  = coluna(cab, ['tarefa']);
  var cSta  = coluna(cab, ['status']);
  if(!cProd || !cTar) throw new Error('não achei as colunas do sprint na aba '+d.abaSprint);

  var brutas = aba.getRange(cab.linha+1, cTar, Math.max(aba.getLastRow()-cab.linha,1), 1)
                  .getValues();
  var tarefas = brutas.map(function(l){ return chaveAula(l[0]); });

  var linha = proximaLinha(aba, cab.linha, cProd, cTar);
  garantirLinhas(aba, linha + aulas.length);
  var postas = 0, repetidas = 0, corrigidas = 0, trocadas=0;
  aulas.forEach(function(a){
    var onde = tarefas.indexOf(chaveAula(a));
    if(onde >= 0){
      repetidas++;
      var atual = String(brutas[onde][0]||'');
      var melhor = maisCompleta(atual, a);
      if(melhor !== atual){ aba.getRange(cab.linha+1+onde, cTar).setValue(melhor); corrigidas++; }
      /* Dela, 21/12: relancar a mesma diaria so para trocar o status
         acerta a linha que JA existe, em vez de criar outra. So o status;
         nenhuma outra coluna da linha e tocada.                        */
      if(cSta && d.status){
        var celSt=aba.getRange(cab.linha+1+onde, cSta);
        if(String(celSt.getValue()).trim()!==String(d.status).trim()){
          celSt.setValue(d.status); trocadas++;
        }
      }
      return;
    }   /* já lançada */
    if(cProd)  aba.getRange(linha, cProd ).setValue(d.produto || 'Cifra Club ');
    if(cCanal) aba.getRange(linha, cCanal).setValue(d.canal||'');
    if(cTipo)  aba.getRange(linha, cTipo ).setValue(d.tipoSprint||'');
    if(cInst)  aba.getRange(linha, cInst ).setValue(d.instrutor||'');
    aba.getRange(linha, cTar).setValue(a);
    if(cSta)   aba.getRange(linha, cSta  ).setValue(d.status||'Done');
    linha++; postas++;
  });
  return {recado:'sprint: '+postas+' linha(s)'+(repetidas?' ('+repetidas+' já estava(m) lá)':'')
            +(corrigidas?' ('+corrigidas+' nome(s) corrigido(s))':'')+(trocadas?' ('+trocadas+' status trocado(s))':''),
          postas:postas, repetidas:repetidas, trocadas:trocadas};
}

/* ---- ferramentas -------------------------------------------------- */

function abrir(id, nome){
  if(!id || id.indexOf('COLE_AQUI')===0)
    throw new Error('falta preencher o ID da planilha lá em cima no script');
  var pl = SpreadsheetApp.openById(id);
  var querida = limpar(nome);
  var achada = pl.getSheets().filter(function(s){ return limpar(s.getName())===querida; })[0];
  if(!achada) throw new Error('a aba "'+nome+'" não existe nessa planilha');
  return achada;
}

/* O cabeçalho não está sempre na linha 1: algumas abas têm título em cima. */
function cabecalho(aba, pista){
  var alto = Math.min(8, aba.getLastRow()||1);
  var bloco = aba.getRange(1,1,alto, aba.getLastColumn()||1).getValues();
  for(var i=0;i<bloco.length;i++){
    var achou = bloco[i].some(function(c){ return limpar(c).indexOf(pista)>=0; });
    if(achou){
      var mapa = {};
      bloco[i].forEach(function(c,j){ var k=limpar(c); if(k && !mapa[k]) mapa[k]=j+1; });
      return {linha:i+1, mapa:mapa};
    }
  }
  throw new Error('não achei a linha de cabeçalho da aba '+aba.getName());
}

function coluna(cab, nomes){
  for(var i=0;i<nomes.length;i++) if(cab.mapa[nomes[i]]) return cab.mapa[nomes[i]];
  for(var k in cab.mapa) for(var j=0;j<nomes.length;j++)
    if(k.indexOf(nomes[j])>=0) return cab.mapa[k];
  return 0;
}

/* Tira acento, espaço dobrado e maiúscula: "Data  de Gravação" = "data de gravacao" */
function limpar(v){
  if(v instanceof Date) return '';
  return String(v==null?'':v).normalize('NFD').replace(/[\u0300-\u036f]/g,'')
         .replace(/\s+/g,' ').trim().toLowerCase();
}

/* ---- a mesma aula escrita de dois jeitos -------------------------------
   O "limpar" tira acento e maiuscula, mas GUARDA a pontuacao. Por isso
   "Acai - Djavan (Simplificada)" e "Acai - Djavan Simplificada" passavam
   como aulas diferentes e entravam duas vezes. Aqui a pontuacao tambem
   sai, so para COMPARAR — o que fica escrito e sempre a forma completa. */
function chaveAula(v){
  return limpar(v).replace(/[^a-z0-9]+/g,' ').trim();
}
/* Qual das duas escritas vale mais. Regra da Bru, 24/11:
   1) ganha quem tem a versao entre parenteses
   2) empatou: quem tem mais acentos
   3) empatou de novo: a mais comprida                                   */
function maisCompleta(a, b){
  var A = String(a==null?'':a).trim(), B = String(b==null?'':b).trim();
  if(!A) return B;
  if(!B) return A;
  var pa = /\([^)]*\)/.test(A) ? 1 : 0, pb = /\([^)]*\)/.test(B) ? 1 : 0;
  if(pa !== pb) return pa > pb ? A : B;
  var ca = (A.normalize('NFD').match(/[\u0300-\u036f]/g)||[]).length;
  var cb = (B.normalize('NFD').match(/[\u0300-\u036f]/g)||[]).length;
  if(ca !== cb) return ca > cb ? A : B;
  if(A.length !== B.length) return A.length > B.length ? A : B;
  return A;
}

function dataDoTexto(t){
  var m = String(t||'').match(/(\d{1,2})\D+(\d{1,2})\D+(\d{2,4})/);
  if(!m) throw new Error('data "'+t+'" não deu pra entender');
  var ano = parseInt(m[3],10); if(ano<100) ano += 2000;
  return new Date(ano, parseInt(m[2],10)-1, parseInt(m[1],10));
}

function linhaDaData(aba, linhaCab, cData, data, fuso){
  var ult = aba.getLastRow();
  if(ult<=linhaCab) return 0;
  var vals = aba.getRange(linhaCab+1, cData, ult-linhaCab, 1).getValues();
  var querida = Utilities.formatDate(data, fuso, 'dd/MM/yyyy');
  for(var i=vals.length-1;i>=0;i--){                 /* de baixo pra cima */
    var v = vals[i][0];
    if(v instanceof Date && Utilities.formatDate(v, fuso, 'dd/MM/yyyy')===querida)
      return linhaCab+1+i;
  }
  return 0;
}

/* A primeira linha livre depois da última preenchida — aproveita as
   linhas prontas que já têm caixinha de seleção. */
function proximaLinha(aba, linhaCab, cA, cB){
  var ult = aba.getLastRow();
  if(ult<=linhaCab) return linhaCab+1;
  var a = aba.getRange(linhaCab+1, cA, ult-linhaCab, 1).getValues();
  var b = cB ? aba.getRange(linhaCab+1, cB, ult-linhaCab, 1).getValues() : a;
  for(var i=a.length-1;i>=0;i--){
    var temA = String(a[i][0]||'').trim() && String(a[i][0]).toLowerCase()!=='false';
    var temB = String(b[i][0]||'').trim() && String(b[i][0]).toLowerCase()!=='false';
    if(temA || temB) return linhaCab+1+i+1;
  }
  return linhaCab+1;
}

/* teste da regra dos nomes. So le, nao toca em planilha nenhuma. */
function testarNomes(){
  var casos = [
    ['Açaí - Djavan (Simplificada)','Açaí - Djavan Simplificada'],
    ['Açaí - Djavan Simplificada','Açaí - Djavan (Simplificada)'],
    ['Acai - Djavan (Simplificada)','Açaí - Djavan (Simplificada)'],
    ['ACAI - DJAVAN  (simplificada)','Açaí - Djavan (Simplificada)'],
    ['Skyfall - Adele','Skyfall - Adele (Completa)'],
    ['Creep - Radiohead','Creep - Radiohead']
  ];
  var L = [];
  casos.forEach(function(c){
    var mesma = chaveAula(c[0]) === chaveAula(c[1]);
    L.push((mesma?'MESMA  ':'OUTRA  ') + ' | ganha: ' + maisCompleta(c[0],c[1])
           + '   [' + c[0] + ']  x  [' + c[1] + ']');
  });
  var t = L.join('\n');
  Logger.log(t);
  return t;
}


/* =====================================================================
   O LUGAR DE ESCREVER NASCE SOZINHO
   ---------------------------------------------------------------------
   Duas faltas que faziam o lançamento morrer, e agora não fazem mais:

   1. A ABA DO MÊS DO SPRINT NÃO EXISTE  ->  abaDoSprint cria, na frente
      das outras, e cabecalhoOuHerdar copia o cabeçalho do mês anterior,
      ou completa só o que falta se ele estiver pela metade.
      Desenhado em 15/12; chegou ao script em 21/12.

   2. A GRADE DA ABA ACABOU  ->  garantirLinhas estica a grade.
      Pedido dela, 21/12. Antes, quando a próxima linha livre caía depois
      do fim da grade, o Sheets recusava o endereço e o lançamento morria
      sem dizer o que fazer.
   ===================================================================== */


/* ---- a grade cresce quando acaba ---------------------------------- */

/* Linha depois do fim da grade: o Sheets recusa o endereço. Aqui a aba
   ganha as linhas que faltam, mais uma folga, para não crescer de uma em
   uma a cada lançamento. Só acrescenta no fim: não move, não apaga e não
   encosta no que já estava escrito. */
function garantirLinhas(aba, linha){
  var max = aba.getMaxRows();
  if(linha <= max) return;
  aba.insertRowsAfter(max, (linha - max) + 20);
}


/* ---- a aba do mês do sprint --------------------------------------- */

/* Acha a aba do mês; não achando, cria. */
function abaDoSprint(nome){
  if(!limpar(nome)) throw new Error('faltou o mês do sprint');
  var pl = SpreadsheetApp.openById(ID_SPRINT);
  var querida = limpar(nome);
  var achada = pl.getSheets().filter(function(s){
    return limpar(s.getName()) === querida;
  })[0];
  if(achada) return achada;
  return pl.insertSheet(nome, 0);     /* na frente: a planilha vai do novo pro velho */
}


/* ---- de onde copiar o cabeçalho ----------------------------------- */

/* A primeira outra aba cujo cabeçalho tenha TODAS as colunas exigidas.
   Como as abas vêm da mais nova pra mais velha, é o mês anterior. */
function modeloDeCabecalho(aba, pista, exigidas){
  var achado = null;
  aba.getParent().getSheets().forEach(function(s){
    if(achado || s.getSheetId() === aba.getSheetId()) return;
    try{
      var c = cabecalho(s, pista);
      var falta = exigidas.filter(function(n){ return !coluna(c, [n]); });
      if(falta.length) return;                   /* capenga: não serve de modelo */
      achado = { nome: s.getName(),
                 titulos: s.getRange(c.linha, 1, 1, s.getLastColumn()).getValues()[0] };
    }catch(e){ /* essa aba não tem cabeçalho; segue procurando */ }
  });
  return achado;
}


/* ---- o cabeçalho, criado ou completado ---------------------------- */

function cabecalhoOuHerdar(aba, pista, exigidas){
  exigidas = exigidas || [pista];
  var c = null;

  try{
    c = cabecalho(aba, pista);
  }catch(e){
    if(aba.getLastRow() > 0) throw e;            /* tem dado, sem título: não mexe */

    var m = modeloDeCabecalho(aba, pista, exigidas);
    if(!m) throw new Error('a aba '+aba.getName()+' está vazia e não achei nenhuma '+
      'aba com o cabeçalho completo para copiar (precisa de: '+exigidas.join(', ')+')');

    aba.getRange(1, 1, 1, m.titulos.length).setValues([m.titulos]);
    aba.setFrozenRows(1);
    return cabecalho(aba, pista);
  }

  /* chegou aqui: tem cabeçalho. Falta alguma coluna? */
  var falta = exigidas.filter(function(n){ return !coluna(c, [n]); });
  if(!falta.length) return c;

  var mod = modeloDeCabecalho(aba, pista, exigidas);
  if(!mod) throw new Error('faltam as colunas '+falta.join(', ')+' na aba '+
    aba.getName()+', e não achei nenhuma aba com o cabeçalho completo para copiar');

  var larg  = Math.max(mod.titulos.length, aba.getLastColumn());
  var atual = aba.getRange(c.linha, 1, 1, larg).getValues()[0];

  /* os títulos que já existem têm que bater com os do modelo, na mesma
     posição. Se não baterem, a planilha é outra e preencher por posição
     escreveria na coluna errada. */
  var briga = [];
  for(var i=0; i<larg; i++){
    var tem = limpar(atual[i]), mol = limpar(mod.titulos[i]);
    if(tem && mol && tem !== mol) briga.push((i+1)+'ª: "'+atual[i]+'" x "'+mod.titulos[i]+'"');
  }
  if(briga.length)
    throw new Error('não completei o cabeçalho da aba '+aba.getName()+
      ': as colunas não batem com as de '+mod.nome+' — '+briga.join('; '));

  /* preenche SÓ o que está vazio, célula por célula */
  var postos = [];
  for(var j=0; j<larg; j++){
    if(limpar(atual[j]) || !limpar(mod.titulos[j])) continue;
    aba.getRange(c.linha, j+1).setValue(mod.titulos[j]);
    postos.push(mod.titulos[j]);
  }
  if(!postos.length)
    throw new Error('faltam as colunas '+falta.join(', ')+' na aba '+aba.getName()+
      ' e não há célula vazia no cabeçalho para preencher');

  c = cabecalho(aba, pista);
  var ainda = exigidas.filter(function(n){ return !coluna(c, [n]); });
  if(ainda.length)
    throw new Error('completei o cabeçalho da aba '+aba.getName()+' com '+
      postos.join(', ')+', mas ainda faltam: '+ainda.join(', '));
  return c;
}
