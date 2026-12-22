# A pasta do fonte

Aqui mora o **código de origem** do site. O site publicado é o
`index.html` da raiz — não é nenhum arquivo desta pasta.

## Os dois .html, e por que não se confundem

| arquivo | o que é | tamanho |
|---|---|---|
| `../index.html` | **o site publicado.** Tem as bibliotecas coladas dentro. | ~2,3 MB |
| `gerador-rtf-tp.html` | **o mesmo site sem as bibliotecas.** É neste que se edita. | ~300 KB |

**Nunca subir o `gerador-rtf-tp.html` no lugar do `index.html`.** Sem as
bibliotecas o site para de ler PDF, de gerar o PDF do fluxo e o QR.

## Como um vira o outro

```
gerador-rtf-tp.html  +  bibliotecas.html  --montar.py-->  index.html
```

O `bibliotecas.html` (1,9 MB — html2canvas, jsPDF, qrcode-generator,
pdf.js) **não está aqui de propósito**: é biblioteca de terceiros e dá
para extrair de volta de qualquer `index.html` publicado.

## A pasta scripts/

Cópias dos quatro scripts que rodam no Apps Script da planilha Diária
Offload, **sem o valor das chaves** — onde havia token ou chave de API
está escrito `COLE_AQUI_O_TOKEN` e `COLE_AQUI_A_CHAVE`.

**A fonte da verdade é o editor do Apps Script**, não estas cópias. Elas
servem para ler, comparar e ter histórico de versão. Para voltar atrás,
usar o histórico do próprio Apps Script.

## Onde está a documentação

No projeto do Claude, não aqui. Começa pelo `conferir_antes_de_alterar.md`.
