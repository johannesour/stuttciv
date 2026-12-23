// Liste aller Erweiterungen. Ein neues Thema: Datei anlegen, hier eintragen.
// Die Reihenfolge bestimmt die der Schalter, Abschnitte und Beratersätze.
export const FEATURES = [
  () => import("./oepnv.js"),
  () => import("./pendler.js"),
  () => import("./verkehr.js"),
  () => import("./regionalplan.js"),
  () => import("./ressourcen.js"),
  () => import("./weltmarktfuehrer.js"),
  () => import("./forschung.js"),
  () => import("./militaer.js"),
  () => import("./gruenderorte.js"),
];
