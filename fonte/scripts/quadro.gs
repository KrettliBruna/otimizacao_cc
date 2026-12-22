/* =====================================================================
   QUADRO DO GITHUB — Conteúdo Audiovisual
   Lê os cartões do projeto 279 e escreve numa aba da planilha.
   Só lê: o token tem permissão de leitura de projetos e nada mais.
   ===================================================================== */

var GH_TOKEN  = 'COLE_AQUI_O_TOKEN';
var GH_ORG    = 'StudioSol';
var GH_PROJ   = 279;
var ABA_QUADRO = 'Quadro GitHub';

/* ------------------------------------------------------------------ */

function atualizarQuadro(){
  var itens = [], cursor = null, voltas = 0;

  while(voltas < 60){
    var r = githubGraphQL(CONSULTA, {org:GH_ORG, num:GH_PROJ, cursor:cursor});
    var proj = r.organization && r.organization.projectV2;
    if(!proj) throw new Error('não achei o projeto '+GH_PROJ+' na organização '+GH_ORG);

    (proj.items.nodes||[]).forEach(function(n){ itens.push(achatar(n)); });

    if(!proj.items.pageInfo.hasNextPage) break;
    cursor = proj.items.pageInfo.endCursor;
    voltas++;
  }

  escreverQuadro(itens);
  var recado = itens.length+' cartões gravados na aba "'+ABA_QUADRO+'".';
  var semTitulo = itens.filter(function(i){ return !i.titulo; }).length;
  if(semTitulo) recado += '  ATENÇÃO: '+semTitulo+' cartões vieram sem título — '+
    'provavelmente falta permissão de leitura do repositório.';
  return avisoQuadro(recado);
}

/* ---- o que vem de cada cartão ------------------------------------ */

function achatar(n){
  var c = n.content || {};
  var item = {
    titulo: c.title || '',
    numero: c.number || '',
    url:    c.url || '',
    estado: c.state || '',
    campos: {}
  };
  ((n.fieldValues && n.fieldValues.nodes) || []).forEach(function(v){
    if(!v || !v.field || !v.field.name) return;
    var valor = (v.name !== undefined) ? v.name
              : (v.text !== undefined) ? v.text
              : (v.date !== undefined) ? v.date
              : (v.number !== undefined) ? v.number : '';
    if(valor !== '' && valor !== null) item.campos[v.field.name] = valor;
  });
  /* O titulo tambem e um campo do proprio quadro. Quando o token nao
     alcanca o repositorio onde a issue mora, content.title vem vazio —
     mas o campo "Title" do quadro vem, e diz exatamente a mesma coisa.
     Ler os dois evita pedir permissao de repositorio so pelo titulo.  */
  if(!item.titulo) item.titulo = item.campos['Title'] || '';
  return item;
}

/* ---- a aba ------------------------------------------------------- */

function escreverQuadro(itens){
  var pl = SpreadsheetApp.openById(ID_OFFLOAD);
  var aba = pl.getSheetByName(ABA_QUADRO) || pl.insertSheet(ABA_QUADRO);

  /* as colunas do quadro saem dos próprios cartões */
  var nomes = [], visto = {};
  itens.forEach(function(i){ for(var k in i.campos) if(!visto[k]){ visto[k]=1; nomes.push(k); } });
  nomes.sort();

  var cab = ['titulo','numero','estado','url'].concat(nomes);
  var linhas = itens.map(function(i){
    return [i.titulo, i.numero, i.estado, i.url]
      .concat(nomes.map(function(k){ return i.campos[k]!==undefined ? i.campos[k] : ''; }));
  });

  aba.clear();
  aba.getRange(1,1,1,cab.length).setValues([cab]);
  if(linhas.length) aba.getRange(2,1,linhas.length,cab.length).setValues(linhas);
  aba.setFrozenRows(1);
}

/* ---- GitHub ------------------------------------------------------ */

var CONSULTA =
 'query($org:String!,$num:Int!,$cursor:String){'+
 ' organization(login:$org){ projectV2(number:$num){ title'+
 '  items(first:100, after:$cursor){'+
 '   pageInfo{ hasNextPage endCursor }'+
 '   nodes{'+
 '    content{'+
 '     ... on Issue{ number title url state }'+
 '     ... on DraftIssue{ title }'+
 '     ... on PullRequest{ number title url state }'+
 '    }'+
 '    fieldValues(first:30){ nodes{'+
 '     ... on ProjectV2ItemFieldSingleSelectValue{ name field{ ... on ProjectV2FieldCommon{ name } } }'+
 '     ... on ProjectV2ItemFieldTextValue{ text field{ ... on ProjectV2FieldCommon{ name } } }'+
 '     ... on ProjectV2ItemFieldDateValue{ date field{ ... on ProjectV2FieldCommon{ name } } }'+
 '     ... on ProjectV2ItemFieldNumberValue{ number field{ ... on ProjectV2FieldCommon{ name } } }'+
 '    } }'+
 '   } } } } }';

function githubGraphQL(consulta, variaveis){
  var r = UrlFetchApp.fetch('https://api.github.com/graphql', {
    method:'post',
    contentType:'application/json',
    headers:{ Authorization:'bearer '+GH_TOKEN, 'User-Agent':'vassoura-brutos' },
    payload: JSON.stringify({query:consulta, variables:variaveis}),
    muteHttpExceptions:true });

  var codigo = r.getResponseCode(), texto = r.getContentText();

  if(codigo === 401) throw new Error('o token foi recusado — confira se copiou inteiro');
  if(codigo === 403){
    if(/SAML|SSO/i.test(texto))
      throw new Error('o token precisa ser autorizado para a organização: '+
        'na lista de tokens do GitHub, clique em "Configure SSO" ao lado dele');
    throw new Error('acesso negado pelo GitHub: '+texto.slice(0,300));
  }
  if(codigo !== 200) throw new Error('o GitHub respondeu '+codigo+': '+texto.slice(0,300));

  var dados = JSON.parse(texto);
  if(dados.errors && dados.errors.length){
    var m = dados.errors.map(function(e){ return e.message; }).join(' | ');
    if(/scope|permission|resource not accessible/i.test(m))
      throw new Error('falta permissão no token: '+m);
    throw new Error('o GitHub reclamou: '+m);
  }
  return dados.data;
}

function avisoQuadro(texto){
  try{ SpreadsheetApp.getActiveSpreadsheet().toast(texto, 'Quadro GitHub', 8); }catch(e){}
  Logger.log(texto);
  return texto;
}

/* ---- diagnostico do token: SO LE, nao muda nada ------------------- */
function conferirToken(){
  var L = [];
  var cab = { Authorization:'bearer ' + GH_TOKEN, 'User-Agent':'vassoura-brutos' };

  try{
    var r = UrlFetchApp.fetch('https://api.github.com/user',
      { headers:cab, muteHttpExceptions:true });
    var h = r.getAllHeaders();
    var esc = h['x-oauth-scopes'];
    if(esc === undefined) esc = h['X-OAuth-Scopes'];
    L.push('1) /user respondeu ' + r.getResponseCode());
    var u = {};
    try{ u = JSON.parse(r.getContentText() || '{}'); }catch(e){}
    L.push('   conta: ' + (u.login || u.message || '?'));
    L.push('   ESCOPOS DO TOKEN: ' +
      (esc === undefined ? '(o GitHub nao mandou o cabecalho)' : (esc === '' ? '(NENHUM)' : esc)));
  }catch(e){ L.push('1) falhou: ' + e.message); }

  try{
    var o = UrlFetchApp.fetch('https://api.github.com/orgs/' + GH_ORG,
      { headers:cab, muteHttpExceptions:true });
    L.push('2) /orgs/' + GH_ORG + ' respondeu ' + o.getResponseCode());
    if(o.getResponseCode() !== 200) L.push('   ' + o.getContentText().slice(0, 200));
  }catch(e){ L.push('2) falhou: ' + e.message); }

  try{
    var q = 'query($org:String!){ organization(login:$org){' +
            ' projectsV2(first:50){ nodes{ number title closed } } } }';
    var g = UrlFetchApp.fetch('https://api.github.com/graphql', {
      method:'post', contentType:'application/json', headers:cab,
      payload: JSON.stringify({ query:q, variables:{ org:GH_ORG } }),
      muteHttpExceptions:true });
    L.push('3) graphql respondeu ' + g.getResponseCode());
    var d = {};
    try{ d = JSON.parse(g.getContentText() || '{}'); }catch(e){}
    if(d.errors && d.errors.length)
      L.push('   erros: ' + d.errors.map(function(e){ return e.message; }).join(' | '));
    var org = d.data && d.data.organization;
    if(!org){
      L.push('   NAO enxergou a organizacao ' + GH_ORG);
    } else {
      var ns = (org.projectsV2 && org.projectsV2.nodes) || [];
      L.push('   projetos visiveis: ' + ns.length);
      var achou = false;
      ns.forEach(function(p){
        if(p.number === GH_PROJ) achou = true;
        L.push('   #' + p.number + (p.number === GH_PROJ ? '  <<< E ESTE' : '') +
               '  ' + p.title + (p.closed ? '  (fechado)' : ''));
      });
      if(!achou) L.push('   >>> o numero ' + GH_PROJ + ' NAO esta na lista acima');
    }
  }catch(e){ L.push('3) falhou: ' + e.message); }

  var texto = L.join('\n');
  Logger.log(texto);
  return texto;
}


/* ---- segundo diagnostico: SO LE. Separa "nao existe" de "nao posso ver". */
function conferirQuadro2(){
  var L = [];
  var cab = { Authorization:'bearer ' + GH_TOKEN, 'User-Agent':'vassoura-brutos' };
  var q =
    'query($org:String!){' +
    ' organization(login:$org){ id name' +
    '   projectsV2(first:50){ totalCount nodes{ number title closed } } }' +
    ' viewer { login' +
    '   organizations(first:20){ nodes{ login } }' +
    '   projectsV2(first:30){ totalCount nodes{ number title } } } }';
  var g = UrlFetchApp.fetch('https://api.github.com/graphql', {
    method:'post', contentType:'application/json', headers:cab,
    payload: JSON.stringify({ query:q, variables:{ org:GH_ORG } }),
    muteHttpExceptions:true });
  L.push('graphql respondeu ' + g.getResponseCode());
  var d = {};
  try{ d = JSON.parse(g.getContentText() || '{}'); }catch(e){}
  if(d.errors && d.errors.length)
    L.push('erros: ' + d.errors.map(function(e){ return e.message; }).join(' | '));

  var o = d.data && d.data.organization;
  if(!o){ L.push('ORG: nao resolveu'); }
  else {
    var pv = o.projectsV2 || {};
    L.push('ORG ' + o.name + ' resolveu.');
    L.push('  quadros da org — totalCount: ' + pv.totalCount +
           ' | devolvidos: ' + ((pv.nodes||[]).length));
    (pv.nodes||[]).forEach(function(p){ L.push('   #' + p.number + '  ' + p.title); });
  }

  var v = d.data && d.data.viewer;
  if(v){
    L.push('VIEWER: ' + v.login);
    L.push('  organizacoes que ele enxerga: ' +
      (((v.organizations||{}).nodes)||[]).map(function(x){ return x.login; }).join(', ') || '(nenhuma)');
    var vp = v.projectsV2 || {};
    L.push('  quadros pessoais — totalCount: ' + vp.totalCount);
    (vp.nodes||[]).forEach(function(p){ L.push('   #' + p.number + '  ' + p.title); });
  }
  var t = L.join('\n');
  Logger.log(t);
  return t;
}
