/**
 * web/logic/borderCrossings.ts
 *
 * What: ANAF's 38 border crossings (PTF codes) with the neighbouring country, for the Review picker.
 * Why:  the operator must pick from ANAF's list (WORKFLOW Stage 5 border trap), never a guess.
 *       Copied from docs/etransport/reference-data/border-crossings.json (ANAF XSD v2).
 */
export const BORDER_CROSSINGS: [code: number, name: string, neighbour: string | null][] = [
  [1, "Petea", "HU"],
  [2, "Borș", "HU"],
  [3, "Vărșand", "HU"],
  [4, "Nădlac", "HU"],
  [5, "Calafat", "BG"],
  [6, "Bechet", "BG"],
  [7, "Turnu Măgurele", "BG"],
  [8, "Zimnicea", "BG"],
  [9, "Giurgiu", "BG"],
  [10, "Ostrov", "BG"],
  [11, "Negru Vodă", "BG"],
  [12, "Vama Veche", "BG"],
  [13, "Călărași", "BG"],
  [14, "Corabia", "BG"],
  [15, "Oltenița", "BG"],
  [16, "Carei", "HU"],
  [17, "Cenad", "HU"],
  [18, "Episcopia Bihor", "HU"],
  [19, "Salonta", "HU"],
  [20, "Săcuieni", "HU"],
  [21, "Turnu", "HU"],
  [22, "Urziceni", "HU"],
  [23, "Valea lui Mihai", "HU"],
  [24, "Vladimirescu", "HU"],
  [25, "Porțile de Fier 1", "RS"],
  [26, "Naidăș", "RS"],
  [27, "Stamora Moravița", "RS"],
  [28, "Jimbolia", "RS"],
  [29, "Halmeu", "UA"],
  [30, "Stânca Costești", "MD"],
  [31, "Sculeni", "MD"],
  [32, "Albița", "MD"],
  [33, "Oancea", "MD"],
  [34, "Galați Giurgiulești", "MD"],
  [35, "Constanța Sud Agigea", null],
  [36, "Siret", "UA"],
  [37, "Nădlac 2 - A1", "HU"],
  [38, "Borș 2 - A3", "HU"],
];
