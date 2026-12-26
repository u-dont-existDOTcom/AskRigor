/** Owner answer 403. A new section is one entry; all routes/input lists use this registry. */
export interface AtlasTraditionSection {
  key: string; label: string; description: string; compare?: boolean;
}
export const ATLAS_TRADITIONS: readonly AtlasTraditionSection[] = Object.freeze([
  { key: "tibetan-medicine", label: "Tibetan medicine (Sowa Rigpa)",
    description: "Tibetan medicine, with each finding naming the practice or preparation tested." },
  { key: "ayurveda-and-siddha", label: "Ayurveda and Siddha",
    description: "Ayurveda’s texts, regional and household practices and modern products. Siddha is a separate Tamil system." },
  { key: "tcm", label: "TCM: standardized Chinese medicine", compare: true,
    description: "Chinese medicine standardized in China from the 1950s, including its modern products." },
  { key: "ccm", label: "CCM: classical Chinese medicine", compare: true,
    description: "Classical Chinese texts and the schools that follow them. Kampo is Japan’s own tradition of using the classical formulas." },
]);
export const traditionSectionOf = (key: string) => ATLAS_TRADITIONS.find(section => section.key === key);
export const traditionsPath = (key?: string) => key === undefined ? "/atlas/traditions" : `/atlas/traditions/${key}`;
export const TRADITION_MIN_FINDINGS = 3;
