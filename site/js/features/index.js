// Liste aller Erweiterungen. Ein neues Thema: Datei anlegen, hier eintragen.
export const FEATURES = [
  () => import("./regionalplan.js"),
  () => import("./ressourcen.js"),
  () => import("./weltmarktfuehrer.js"),
  () => import("./forschung.js"),
  () => import("./militaer.js"),
  () => import("./gruenderorte.js"),
];
