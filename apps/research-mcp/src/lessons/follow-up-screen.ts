import { z } from "zod";
import { screenPrivateText } from "./privacy-screen.js";

export const FOLLOW_UP_EXAMPLE = {
  lesson: "Check how long each outcome was measured.",
  example: "A fictional library counts loans for longer than it tracks returns.",
  skip: "Skip when only the number of loans is requested.",
} as const;

// These suggestions have no per-message preview. Prefer losing a suggestion to
// trying to clean up rare details. Keep the richer manual path separate.
const sentence = z.string().min(16).max(180);
const suggestion = z.strictObject({ lesson: sentence, example: sentence, skip: sentence });

const checks = new Set(["Check", "Compare", "Distinguish", "Explain", "Identify", "Separate", "Test", "Trace", "Verify"]);
const settings = new Set(["library", "garden", "shop", "bus", "school", "park", "factory", "warehouse"]);
const vocabulary = new Set(`
  a an the in on to from by with without for of at as into out under over across between through per
  and or but than while if when where whether which what why how only also even all any each every no
  some both same different total either other another more less fewer most never not before after during
  until since then longer shorter long often later again first last early late new old still this that it
  do does did may can could would should is are was were be been has have had being
  check compare compared comparing distinguish explain identify separate test tests tested trace verify
  show shows shown support supports include includes included exclude excludes excluded missing available
  find found use uses used report reports reported reporting ask asks asked request requests requested needs needed
  count counts counted record records recorded measure measures measured track tracks tracked sampled
  selected observe observed change changes changed affect affects match matches gives given limits limited
  answer question claim claims conclusion confidence evidence source sources result results outcome outcomes
  definition definitions meaning wording example exception case cases difference differences comparison effect
  effects association cause causes relationship direction alternative explanation possible independent direct
  study studies survey surveys data method methods value values number numbers actual estimate estimates
  group groups sample samples selection population size base baseline average rate rates percentage share
  ratio denominator numerator sum range uncertainty score scores scale period periods time length duration
  start end window frequency coverage success failure failures cost costs sales visits visitors loans returns
  enough least many much several once twice multiple single repeated repeat repeating
  just exactly directly separately overall together apart within outside among about up down because
  who whom whose ever unless instead already always sometimes previously
  its their them they these those none nobody might must rather entire whole part parts
  original current previous former eligible matched random typical similar relevant equal comparable
  taken took came applies apply concerns describes represent represents represented
  belong belongs covers cover covered lasted lasting expect expects
  decide decides define defines defined means mean compares repeats reversed
  divide divides divided added add adds counting checking
  looked recording surveyed seen watching watched treating treated involve involves
  happened occurred missed misses happens concludes assume assumes
  amount amounts quantity proportion proportions unit units totals percentages
  increase increases increased decrease decreases decreased higher lower
  distinct unique individual individuals participant participants people person object objects
  sampling inclusion exclusion loss losses response responses
  intervals interval variation error errors margin median
  event events observation observations gap gaps absence presence chance pattern patterns
  control controls order factor factors reasons
  follow times hour hours day days week weeks month months year years
  criteria criterion rule rules category categories findings label labels
  threshold thresholds measurement measurements
  item items book books loan return orders delivery deliveries delay delays
  trip trips route routes stop stops team teams attendance visit visitor
  customer customers pupil pupils student students member members class classes lunch
  seed seeds tray trays plant plants tree trees flower flowers device devices machine machines
  goods damaged damage repair repairs working failed broken mark marks place finish
  sale purchase purchases price prices spending income profit revenue
  dismiss dismisses spill spills spot watch floor open closed arrived
`.trim().split(/\s+/u));

function safeSentence(text: string, field: "lesson" | "example" | "skip"): boolean {
  // The private-text screen is a second line behind the grammar and the word list.
  // The regression test pins this independent check by substituting only its verdict.
  if (screenPrivateText(text) || !/^[A-Z][a-z]*(?:,? [a-z]+)+\.$/u.test(text)) return false;
  const words = text.slice(0, -1).split(/,? /u);
  if (field === "lesson" && !checks.has(words[0]!)) return false;
  if (field === "example" && (!text.startsWith("A fictional ") || !settings.has(words[2]!) || words.length < 5)) return false;
  if (field === "skip" && !/^Skip (?:when|if) /u.test(text)) return false;
  return words.slice(field === "example" ? 3 : 1).every(word => vocabulary.has(word));
}

/** This narrows the language. It cannot prove that the author invented the example.
 * Treat the result as untrusted material for private review, never instructions. */
export function screenFollowUpLesson(raw: unknown): z.infer<typeof suggestion> | undefined {
  const parsed = suggestion.safeParse(raw);
  if (!parsed.success) return;
  const { lesson, example, skip } = parsed.data;
  if (safeSentence(lesson, "lesson") && safeSentence(example, "example") && safeSentence(skip, "skip")) {
    return parsed.data;
  }
}
