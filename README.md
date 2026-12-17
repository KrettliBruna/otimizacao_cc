# Os scripts — onde cada um está e se já foi aplicado

Criado em **17/12/2026**, depois de ela perguntar se as coisas estavam no
projeto ou só no chat. **Estavam só no chat.** Agora estão aqui.

**Por que isto existe:** conversa some, projeto fica. O `montar.py` já se
perdeu uma vez numa troca de máquina em 17/12 e teve que ser reconstruído a
partir do `index.html` publicado. Arquivo que só vive numa conversa é arquivo
que vai sumir.

---

## O que está guardado aqui

| arquivo | o que é | aplicado? |
|---|---|---|
| `lancar-diaria-pronto.gs` | o coração: recebe a diária do site e escreve na Offload e no sprint | **sim**, rodando |
| `grafia-completa.gs` | varre as duas planilhas e deixa o nome da aula na grafia mais completa | **não** — entregue 17/12 |
| `aba-do-mes-sozinha.gs` | cria a aba do mês que falta no sprint e completa cabeçalho pela metade | **não** — entregue 15/12 |
| `nota-vassoura-numerada.gs` | o formato novo da nota da vassoura: numerada, ✓ / X, hífen na explicação | **não** — entregue 15/12 |
| `limpar-recado-dos-apagados.gs` | tira o "revisar" das linhas já marcadas como apagadas | **não** — entregue 15/12 |
| `montar.py` | monta o `index.html` publicável a partir do fonte leve | ferramenta minha |

Cada arquivo começa com um bloco de comentário explicando o que faz e **como
aplicar**. Esse bloco é parte do arquivo: dá para colar inteiro no Apps
Script sem problema.

---

## Antes de aplicar, três coisas

**1. O `limpar-recado-dos-apagados.gs` traz um `onEdit`.** Antes de salvar,
conferir se já existe uma função chamada `onEdit` em outro arquivo do
projeto. **Duas funções com o mesmo nome se atropelam em silêncio** — isso já
quebrou o gerador de TP uma vez.

**2. Depois de mexer no `lancar diaria`, republicar pelo caminho certo:**

```
Implantar → Gerenciar implantações → lápis → Versão: Nova versão
```

Esse caminho **mantém o mesmo endereço**. "Nova implantação" gera um link
diferente e quebra o site até o link novo ser embutido no `index.html`.

**3. Todo script que escreve tem uma função de conferência que não escreve
nada.** Rodar ela primeiro, olhar a lista, e só então rodar a que escreve:

| escreve | confere antes |
|---|---|
| `arrumarGrafias()` | `conferirGrafias()` |
| `limparRecadoDosApagados()` | `conferirRecadosPendentes()` |

---

## O que NÃO está aqui

Os outros scripts que já estão rodando no Apps Script dela —
`relatorio-vassoura.gs` (a vassoura de brutos), `quadro-github.gs` e
`catalogo-youtube.gs`. Eles vivem na conta dela, que é o lugar certo, mas
não têm cópia no projeto. Se ela quiser, é só pedir que eu subo também.

O `index.html` e o fonte `gerador-rtf-tp.html` também não estão: o publicado
tem 2,2 MB (as bibliotecas embutidas) e o fonte tem 240 KB, grande demais
para caber aqui sem atrapalhar a busca do projeto. O `index.html` publicado
mora no GitHub Pages, que é cópia suficiente; o fonte vai nas entregas a cada
mudança.

---

Como a ferramenta funciona e o que não pode mudar sem ela mandar está em
`claude/o_que_ja_esta_certo.md`.
