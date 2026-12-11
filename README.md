# Tamaki · Central

App que junta todos os projetos, um por aba, sem rolar a página.

| Aba | De onde vem |
|---|---|
| Universo | Site que já existe: `/universo/` |
| Tamaki | Site que já existe: `/Tamaki_Personagem/` |
| Escrita | Pasta dentro deste repositório (`projetos/`) |
| Novel | `novel.html`: engine de visual novel point-and-click (roteiro estilo Ren'Py, artes do tablet, gravação em vídeo) |
| Cenas em loop | `loop.html`: cenas de fundo em loop perfeito (estilo painel de VTuber), puxa o cenário do Palco e vira fundo na Novel (`cena loop nome`) |
| Reunião | Junta Universo, Ficha da Tamaki, Biblioteca de Escrita e visual novel numa nota só |

## Como publicar

1. Na conta **tamakishions2-tech**, crie um repositório novo (por exemplo `central`). Não crie uma conta nova.
2. Envie o conteúdo desta pasta, com o `index.html` na raiz.
3. Em Settings > Pages, escolha a branch principal e a pasta raiz.
4. Abra `https://tamakishions2-tech.github.io/central/` e instale pelo menu do navegador ("Adicionar à tela inicial").

Os repositórios `universo` e `Tamaki_Personagem` continuam como estão, com os mesmos nomes (maiúsculas e minúsculas contam). Quando você atualiza um deles, a central já mostra a versão nova.

## Por que na mesma conta

O navegador guarda os dados por endereço (`tamakishions2-tech.github.io`). Na mesma conta, a central enxerga e edita os mesmos dados dos outros sites. Numa conta nova, ela começaria vazia.

## Ainda faltam

- Biblioteca de Escrita: `service-worker.js` (sem ele, não funciona offline).
- Ícones originais do emulador.
