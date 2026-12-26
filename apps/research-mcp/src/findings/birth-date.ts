// Shared findings/dossier birth-date grammar.
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|" +
  "nov(?:ember)?|dec(?:ember)?|janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|" +
  "décembre|decembre|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|" +
  "januar|februar|märz|maerz|juni|juli|oktober|dezember|janeiro|fevereiro|março|marco|maio|junho|julho|setembro|outubro|" +
  "novembro|dezembro|gennaio|febbraio|aprile|maggio|giugno|luglio|settembre|ottobre|dicembre)";
// Letters and digits are a word's; \b reads only ASCII ones, so "né" needs these.
const START = "(?<![\\p{L}\\p{N}])";
const END = "(?![\\p{L}\\p{N}])";
const BORN = `${START}(?:born|née?|nacid[oa]|naci[óo]|geboren|nascid[oa]|nasceu|nat[oa])${END}`;
// A date of birth: born on a day of a month of a year, in any of the six languages; a year alone ("children born in
// 2004") and a group's dates ("women born on 1 May 1950 or later") are a study's, not a person's.
const BORN_ON: readonly RegExp[] = [
  new RegExp(`${BORN}[^.;\\n]{0,24}?${START}\\d{1,2}(?:st|nd|rd|th|er|º|°)?\\.?\\s*(?:de\\s+)?${MONTH}\\.?,?\\s*(?:de\\s+)?\\d{4}`, "giu"),
  new RegExp(`${BORN}[^.;\\n]{0,24}?${START}${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}`, "giu"),
  new RegExp(`${BORN}[^.;\\n]{0,24}?${START}(?:\\d{4}[/.-]\\d{1,2}[/.-]\\d{1,2}|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4})${END}`, "giu"),
];
// A date of birth given as a value ("Date of birth: 1984-04-12", "DOB 12/04/1984"): the field's name alone ("date of
// birth was recorded as a covariate") is a study's (Codex's final check).
const DATE_VALUE = `(?:\\d{4}[/.-]\\d{1,2}[/.-]\\d{1,2}|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}|` +
  `\\d{1,2}(?:st|nd|rd|th|er|º|°)?\\.?\\s*(?:de\\s+)?${MONTH}\\.?,?\\s*(?:de\\s+)?\\d{4}|` +
  `${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4})`;
const BIRTH_DATE = new RegExp(`${START}(?:date of birth|birth ?date|d\\.?o\\.?b\\.?|date de naissance|` +
  `fecha de nacimiento|geburtsdatum|data de nascimento|data di nascita)${END}[^.;\\n]{0,16}?${START}${DATE_VALUE}`, "iu");

// Groups of people a study reports on: with one of them in the text, "their partner" is each one's.
export const GROUPS = /\b(?:patients|participants|people|persons|subjects|individuals|adults|adolescents|children|infants|women|men|mothers|fathers|parents|couples|families|users|respondents|caregivers|carers|volunteers|residents|workers|students|athletes|smokers|survivors|cases|controls|those|they|personnes|sujets|adultes|enfants|femmes|hommes|mères|pères|familles|utilisateurs|pacientes|participantes|personas|sujetos|adultos|niños|mujeres|hombres|madres|familias|usuarios|patienten|teilnehmer|teilnehmerinnen|personen|erwachsene|kinder|frauen|männer|mütter|väter|familien|pessoas|crianças|mulheres|homens|mães|famílias|pazienti|partecipanti|persone|adulti|bambini|donne|uomini|madri|padri|famiglie)\b/iu;

/** A marked birth date in English, French, Spanish, German, Portuguese or Italian, not a study's field name. */
export function hasPersonalBirthDate(text: string): boolean {
  if (BIRTH_DATE.test(text)) return true;
  for (const pattern of BORN_ON) {
    for (const match of text.matchAll(pattern)) {
      if (!GROUPS.test(text.slice(Math.max(0, match.index! - 40), match.index!))) return true;
    }
  }
  return false;
}
