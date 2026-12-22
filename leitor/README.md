# Leitor de Livros
Lê livros em EPUB, PDF, Word ou TXT, um capítulo por vez, com as vozes do Estúdio de voz da Tamaki Central.

- `livro.js`: abre o livro, separa os capítulos e prepara o texto falado (números, romanos, abreviações).
- `documentos.js`: PDF (pdf.js, na pasta `pdf/`, carregado só quando precisa), .docx e .doc.
- `index.html`: estante, leitura e tocador. Livros e áudios (MP3) ficam só no aparelho, no IndexedDB `leitor-livros`.
- A voz usa o mesmo código de ligação da Central (localStorage `tvz_codigo`) e o mesmo Kaggle (`/status`, `/vozes`, `/vozes/usar`, `/falar`).
- `polir.js` é cópia de `voz/polir.js` da Tamaki Central (ajustes em `tamaki-som`).
- Nunca ponha o código de ligação nem livros neste repositório.

Licenças: `pdf/` = pdf.js (Apache-2.0); `lame.js` = @breezystack/lamejs (LGPL-3.0); `lexend.woff2` = Lexend (OFL 1.1).
