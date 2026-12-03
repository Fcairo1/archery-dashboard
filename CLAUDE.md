# Archery Accuracy (dashboard + registrador)

Site estático no GitHub Pages (https://fcairo1.github.io/archery-dashboard/). Repositório **público**
(Pages grátis), então nada de segredo aqui.

- `index.html`: dashboard (Chart.js). `registrar.html`: marcação do alvo no navegador (PWA, fila offline).
- `dados/sessoes.json`: **única fonte de dados.** Lido pelo site e pelo app iOS (`Fcairo1/archery-ios`,
  privado); gravado pelo `registrar.html` e pelo app pela API de Contents do GitHub.
- `test/run-tests.mjs`: `node test/run-tests.mjs`.

## Decisões

- **03/12/2026 — planilha aposentada.** O Google Sheet antigo (sessões de 20/01/2024 a 16/08/2025) foi
  migrado para `dados/sessoes.json` e o site não lê mais a planilha nem tem dados embutidos (`FALLBACK`).
  Sessões migradas têm `origem: "planilha"`, `rodadas: []` e `null` em `alvoMm`/`diametroFlechaMm`/`criadoEm`
  (não se sabe); `distanciaM` vem das eras (10 m até 13/03/24, 14 m até 24/04/24, 18 m depois).
  `media` é a pontuação da planilha (antes de 25/04/2024 é a normalizada do alvo de 3 cores, por isso
  difere da média dos `counts`) — o dashboard usa `media` como pontuação.
- **Marcos** (troca de distância, arco novo…) ficam em `marcos: [{data, texto}]` no próprio JSON.
  Quem grava o arquivo (registrar, app) tem que preservar chaves que não conhece.
- Pontuação 0 = Fora, 1–10 anéis, 11 = X; regra da linha pela borda interna do tubo (`classify()`).
