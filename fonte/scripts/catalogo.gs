/* =====================================================================
   CATÁLOGO DO YOUTUBE — Cifra Club
   Lê a lista de vídeos do canal e escreve numa aba da planilha.
   Só lê: não publica, não edita e não apaga nada no canal.
   ===================================================================== */

var CHAVE_YT  = 'COLE_AQUI_A_CHAVE';
var CANAL_ID  = 'UCpypU2XLYmOsf36xgcgrW3w';          /* Cifra Club */
var ABA_CAT   = 'Catálogo YouTube';
var SEGUNDOS  = 240;   /* para antes do limite de 6 min do Apps Script */

/* ------------------------------------------------------------------ */

function atualizarCatalogo(){
  var inicio = Date.now();
  var props  = PropertiesService.getScriptProperties();
  var aba    = abaCatalogo();
  var jaTem  = idsNaAba(aba);
  var token  = props.getProperty('catPagina') || '';
  var pronto = props.getProperty('catCompleto') === '1';
  var lista  = listaDeUploads();

  var novos = [], conhecidosSeguidos = 0;

  while(true){
    if(Date.now() - inicio > SEGUNDOS*1000) break;

    var pag = chamar('playlistItems', {
      part:'contentDetails,snippet', playlistId:lista, maxResults:50,
      pageToken:token });

    (pag.items||[]).forEach(function(it){
      var id = it.contentDetails.videoId;
      if(jaTem[id]){ conhecidosSeguidos++; return; }
      conhecidosSeguidos = 0;
      jaTem[id] = 1;
      novos.push({id:id, titulo:it.snippet.title,
                  data:it.contentDetails.videoPublishedAt || it.snippet.publishedAt});
    });

    /* já tenho o canal inteiro: paro quando bato em 60 conhecidos seguidos */
    if(pronto && conhecidosSeguidos >= 60){ token=''; break; }

    token = pag.nextPageToken || '';
    if(!token) break;
  }

  if(novos.length){
    juntarDuracoes(novos);
    gravar(aba, novos);
  }

  if(token){
    props.setProperty('catPagina', token);
    return aviso(novos.length + ' vídeos novos gravados. Ainda falta parte do '+
      'canal: clique em Executar outra vez para continuar.');
  }

  props.deleteProperty('catPagina');
  props.setProperty('catCompleto','1');
  props.setProperty('catAtualizado', new Date().toISOString());
  return aviso(novos.length ? (novos.length+' vídeos novos gravados. Catálogo em dia.')
                            : 'Nenhum vídeo novo. Catálogo já estava em dia.');
}

/* ---- a aba ------------------------------------------------------- */

function abaCatalogo(){
  var pl = SpreadsheetApp.openById(ID_OFFLOAD);
  var aba = pl.getSheetByName(ABA_CAT);
  if(!aba){
    aba = pl.insertSheet(ABA_CAT);
    aba.getRange(1,1,1,5).setValues([['id','titulo','publicado','duracao_s','tipo']]);
    aba.setFrozenRows(1);
  }
  return aba;
}

function idsNaAba(aba){
  var ult = aba.getLastRow(), mapa = {};
  if(ult < 2) return mapa;
  aba.getRange(2,1,ult-1,1).getValues().forEach(function(l){
    var v = String(l[0]||'').trim(); if(v) mapa[v]=1; });
  return mapa;
}

function gravar(aba, novos){
  var linhas = novos.map(function(v){
    return [v.id, v.titulo, v.data, v.dur||'', v.tipo||'']; });
  aba.getRange(aba.getLastRow()+1, 1, linhas.length, 5).setValues(linhas);
}

/* ---- API --------------------------------------------------------- */

function listaDeUploads(){
  var r = chamar('channels', {part:'contentDetails', id:CANAL_ID});
  if(!r.items || !r.items.length) throw new Error('canal não encontrado — confira o CANAL_ID');
  return r.items[0].contentDetails.relatedPlaylists.uploads;
}

/* a duração não vem na listagem: busca de 50 em 50, 1 unidade por vez */
function juntarDuracoes(novos){
  for(var i=0;i<novos.length;i+=50){
    var lote = novos.slice(i,i+50);
    var r = chamar('videos', {part:'contentDetails',
                              id:lote.map(function(v){return v.id;}).join(',')});
    var porId = {};
    (r.items||[]).forEach(function(it){ porId[it.id]=it.contentDetails.duration; });
    lote.forEach(function(v){
      var s = segundos(porId[v.id]||'');
      v.dur = s;
      v.tipo = (s && s<=185) ? 'short' : 'video';   /* short vai até 3 min */
    });
  }
}

/* "PT1M30S" vira 90 */
function segundos(iso){
  var m = String(iso).match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if(!m) return '';
  return (parseInt(m[1]||0,10)*3600) + (parseInt(m[2]||0,10)*60) + parseInt(m[3]||0,10);
}

function chamar(recurso, params){
  params.key = CHAVE_YT;
  var partes = [];
  for(var k in params) if(params[k]!=='' && params[k]!=null)
    partes.push(encodeURIComponent(k)+'='+encodeURIComponent(params[k]));
  var url = 'https://www.googleapis.com/youtube/v3/'+recurso+'?'+partes.join('&');

  for(var tentativa=1; tentativa<=3; tentativa++){
    var r = UrlFetchApp.fetch(url, {muteHttpExceptions:true});
    var codigo = r.getResponseCode();
    if(codigo === 200) return JSON.parse(r.getContentText());
    if(codigo === 403){
      var t = r.getContentText();
      if(/quotaExceeded/.test(t))
        throw new Error('a cota do dia acabou — tente amanhã');
      throw new Error('a chave foi recusada: '+t.slice(0,200));
    }
    if(codigo >= 500 && tentativa < 3){ Utilities.sleep(1500*tentativa); continue; }
    throw new Error('o YouTube respondeu '+codigo+': '+r.getContentText().slice(0,200));
  }
}

function aviso(texto){
  try{ SpreadsheetApp.getActiveSpreadsheet().toast(texto, 'Catálogo YouTube', 8); }catch(e){}
  Logger.log(texto);
  return texto;
}
