#!/usr/bin/env python3
"""
Monta o index.html publicavel a partir do fonte leve.

O fonte (gerador-rtf-tp.html) tem uma linha marcadora:

    <!-- BIBLIOTECAS -->

O montador troca essa linha pelo bloco das bibliotecas embutidas
(html2canvas, jsPDF, qrcode-generator e o pdf.js com o worker), que fica
guardado em bibliotecas.html. Por isso a pagina nao busca nada na
internet e funciona no 4G e offline depois de carregar.

    python3 -I montar.py            # fonte -> /mnt/user-data/outputs/index.html

Refeito em 17/12/2026: o montador original se perdeu numa troca de
maquina e foi reconstruido a partir do proprio index.html publicado.
"""
import sys, os

AQUI    = os.path.dirname(os.path.abspath(__file__))
FONTE   = os.environ.get('TP_FONTE', '/home/claude/tp/gerador-rtf-tp.html')
LIBS    = os.environ.get('TP_LIBS',  os.path.join(AQUI, 'bibliotecas.html'))
SAIDA   = os.environ.get('TP_SAIDA', '/mnt/user-data/outputs/index.html')
MARCA   = '<!-- BIBLIOTECAS -->\n'

def main():
    fonte = open(FONTE, encoding='utf-8').read()
    if fonte.count(MARCA) != 1:
        sys.exit('o fonte precisa ter exatamente uma linha "<!-- BIBLIOTECAS -->" '
                 '(achei %d)' % fonte.count(MARCA))
    libs = open(LIBS, encoding='utf-8').read()
    saida = fonte.replace(MARCA, libs, 1)
    open(SAIDA, 'w', encoding='utf-8').write(saida)
    print('montado: %s  (%.2f MB)' % (SAIDA, len(saida.encode('utf-8')) / 1048576))

if __name__ == '__main__':
    main()
