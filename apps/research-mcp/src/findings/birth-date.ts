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
// Complete date forms, used for both birth labels and "born" markers, as well as both ends of a range.
const DAY = String.raw`\d{1,2}(?:st|nd|rd|th|er|º|°)?\.?`;
const DAY_MONTH = String.raw`${DAY}\s*(?:de\s+)?${MONTH}\.?,?`;
const DAY_MONTH_YEAR = String.raw`${DAY_MONTH}\s*(?:de\s+)?\d{4}`;
const MONTH_DAY_YEAR = String.raw`${MONTH}\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}`;
const DATE_VALUE = String.raw`(?:\d{4}[/.-]\d{1,2}[/.-]\d{1,2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|${DAY_MONTH_YEAR}|${MONTH_DAY_YEAR})`;
const BETWEEN = String.raw`(?:\s*[-‐-―−]\s*|\s+(?:to|and)\s+)`;
// A range of days or two complete dates is not one person's birth date. Match it BEFORE a single date,
// at the same position, not by looking for an unrelated range anywhere in the field.
const RANGE_VALUE = String.raw`(?:${DATE_VALUE}${BETWEEN}${DATE_VALUE}|(?:${DAY_MONTH}|${DAY})${BETWEEN}${DAY_MONTH_YEAR}|${MONTH}\.?\s+${DAY}${BETWEEN}${DAY},?\s+\d{4})`;
const BIRTH_VALUE = String.raw`${START}(?:(?<range>${RANGE_VALUE})|(?<date>${DATE_VALUE}))${END}`;
// A date of birth given as a value ("Date of birth: 1984-04-12", "DOB 12/04/1984"), not the field's name alone.
const BIRTH_DATE = new RegExp(`${START}(?:date of birth|birth ?date|d\\.?o\\.?b\\.?|date de naissance|` +
  `fecha de nacimiento|geburtsdatum|data de nascimento|data di nascita)${END}[^.;\\n]{0,16}?${BIRTH_VALUE}`, "giu");
// A group's birth boundary and a year alone are study information, not a particular person's birth date.
const BORN_ON = new RegExp(`${BORN}[^.;\\n]{0,24}?${BIRTH_VALUE}`, "giu");

// Groups of people a study reports on: with one of them in the text, "their partner" is each one's.
export const GROUPS = /\b(?:patients|participants|people|persons|subjects|individuals|adults|adolescents|children|infants|women|men|mothers|fathers|parents|couples|families|users|respondents|caregivers|carers|volunteers|residents|workers|students|athletes|smokers|survivors|cases|controls|those|they|personnes|sujets|adultes|enfants|femmes|hommes|mères|pères|familles|utilisateurs|pacientes|participantes|personas|sujetos|adultos|niños|mujeres|hombres|madres|familias|usuarios|patienten|teilnehmer|teilnehmerinnen|personen|erwachsene|kinder|frauen|männer|mütter|väter|familien|pessoas|crianças|mulheres|homens|mães|famílias|pazienti|partecipanti|persone|adulti|bambini|donne|uomini|madri|padri|famiglie)\b/iu;

/** A marked birth date in English, French, Spanish, German, Portuguese or Italian, not a study's field name. */
export function hasPersonalBirthDate(text: string): boolean {
  for (const match of text.matchAll(BIRTH_DATE)) {
    if (match.groups?.date !== undefined) return true;
  }
  for (const match of text.matchAll(BORN_ON)) {
    if (match.groups?.date !== undefined &&
        !GROUPS.test(text.slice(Math.max(0, match.index! - 40), match.index!))) return true;
  }
  return false;
}
