// Agenda Sorriso — Service Worker mínimo para instalação PWA (Android, iOS e Desktop).
// Não armazena em cache respostas autenticadas nem dados de pacientes/clínicas.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Pass-through: mantém dados clínicos sempre atualizados do servidor.
});
