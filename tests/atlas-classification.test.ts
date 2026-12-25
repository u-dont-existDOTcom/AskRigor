import { readFileSync } from "node:fs";
import { READER_PROBLEM_KEYS, READER_KIND_KEYS, isLegacyHealthPlace } from "../packages/evidence-repository/src/atlas-reader-place-keys.js";
import { createHash } from "node:crypto";
import { atlasChanges } from "../apps/research-mcp/src/atlas/change-signal.js";
import { InMemoryAtlasPlacements } from "@askrigor/evidence-repository";
import { AtlasPlacementReview, atlasPlacementsSchema } from "../apps/research-mcp/src/atlas/placement-review.js";
import { describe, expect, it } from "vitest";
import { splitAtlasClassification, declaredPlaceKeys, classificationProblems } from "../apps/research-mcp/src/atlas/classification.js";
import { ATLAS_CLASSIFICATION_GUIDANCE } from "../apps/research-mcp/src/atlas/classification-guidance.js";
import { ATLAS_READER_PLACE_KEYS, HEALTH, READER_HEALTH } from "../apps/research-mcp/src/atlas/health-tree.js";

const choice = (key: string) => ({ type: "place", key, reason: "Outcome measured here" });
const none = { type: "does_not_apply" };
const places = { problem: choice("gut-health"), kind: choice("supplements") };
const split = (atlas_classification: unknown) => splitAtlasClassification({ findings: [{ claim: "same", atlas_classification }] });

describe("optional Atlas classification, outside the strict card", () => {
  it("strips the group and preserves original ordinal and problem-first home", () => {
    const {card, entries} = splitAtlasClassification({ findings: [{claim:"omitted"}, {claim:"same", atlas_classification:{places}}] });
    expect(card).toEqual({findings:[{claim:"omitted"},{claim:"same"}]});
    expect(entries[0]?.index).toBe(1);
    expect(declaredPlaceKeys(entries[0]!.declaration.places!)).toEqual(["gut-health","supplements"]);
  });
  it.each([
    [{ ...places, kind: choice("gut-health") }, "places.kind.key"],
    [{ ...places, further: { key: "gut-health", reason: "Outcome" } }, "places.further"],
    [{ problem: choice("society-and-history"), kind: choice("medicines") }, "places.kind/further"],
    [{ problem: none, kind: none, further: { key: "gut-health", reason: "Outcome" } }, "places.further"],
    [{ ...places, problem: { ...places.problem, reason: "https://example.com" } }, "places.problem.reason"],
    [{ ...places, problem: { ...places.problem, reason: "ARF-1234" } }, "places.problem.reason"],
  ])("drops the entire places group and identifies the fault (%j)", (raw, path) => {
    const e = split({ places:raw, topic_tags:[{name:"MDMA",other_names:["ecstasy"]}] }).entries[0]!;
    expect(e.declaration.places).toBeUndefined();
    expect(e.declaration.topic_tags).toEqual([{name:"MDMA",other_names:["ecstasy"]}]);
    expect(e.problems.some(p=>p.startsWith(path))).toBe(true);
  });
  it("keeps places and cuts only reasons and suggestions at whole code points", () => {
    const reason = "Measured the outcome " + "x".repeat(128) + "𐐀" + " continued";
    const suggested = "A".repeat(39) + "𐐀" + " more";
    const { entries } = split({ places: { problem: { ...places.problem, reason },
      kind: { type: "no_fitting_place", suggested_name: suggested },
      further: { key: "medicines", reason } }, topic_tags: [{name: suggested, other_names: []}] });
    const e = entries[0]!;
    expect(e.declaration.places).toEqual({
      problem: { ...places.problem, reason: [...reason].slice(0, 150).join("") },
      kind: { type: "no_fitting_place", suggested_name: [...suggested].slice(0, 40).join("") },
      further: { key: "medicines", reason: [...reason].slice(0, 150).join("") }
    });
    expect(e.declaration.topic_tags).toBeUndefined();
    expect(e.problems).toEqual(["places.problem.reason: cut to 150 characters",
      "places.kind.suggested_name: cut to 40 characters", "places.further.reason: cut to 150 characters",
      "topic_tags[0].name: expected 2–40 trimmed characters"]);
    expect(classificationProblems(entries)[0]).toContain("shortened: places.problem.reason: cut");
  });
  it.each([" https://example.com", " reader@example.com", "\u0000end", " ARF-1234"])(
    "checks even the discarded suffix before keeping a place (%j)", suffix => {
      for (const p of [{ ...places, problem: { ...places.problem, reason: "x".repeat(150) + suffix } },
        { ...places, kind: { type: "no_fitting_place", suggested_name: "x".repeat(40) + suffix } }]) {
        const e = split({ places: p }).entries[0]!;
        expect(e.declaration.places).toBeUndefined();
        expect(e.problems.some(problem => problem.includes("cut to"))).toBe(false);
      }
    });
  it("trims surrounding whitespace from every reason before screening or counting, without a note", () => {
    const full = "x".repeat(150);
    const { entries } = split({ places: {
      problem: { ...places.problem, reason: "  Measured here \n" },
      kind: { ...places.kind, reason: full + " \n" },
      further: { key: "medicines", reason: "\n Another measured outcome \t" },
    } });
    expect(entries[0]!.declaration.places).toEqual({
      problem: { ...places.problem, reason: "Measured here" },
      kind: { ...places.kind, reason: full },
      further: { key: "medicines", reason: "Another measured outcome" },
    });
    expect(entries[0]!.problems).toEqual([]);
    const cut = split({ places: { ...places, problem: { ...places.problem, reason: "  " + full + "x \n" } } }).entries[0]!;
    expect(cut.declaration.places?.problem).toEqual({ ...places.problem, reason: full });
    expect(cut.problems).toEqual(["places.problem.reason: cut to 150 characters"]);
  });
  it.each([" \n\t ", " Measured\n here ", " https://example.com ", " reader@example.com "])(
    "still refuses empty or unsafe reasons after trimming (%j)", reason => {
      const e = split({ places: { ...places, problem: { ...places.problem, reason } } }).entries[0]!;
      expect(e.declaration.places).toBeUndefined();
      expect(e.problems[0]).toMatch(/^places\.problem\.reason:/u);
    });
  it("accepts no place, outside health and kind only", () => {
    for(const p of [{problem:none,kind:none},{problem:choice("society-and-history"),kind:none},
      {problem:{type:"no_fitting_place",suggested_name:"A new problem"},kind:choice("medicines")}]) {
      expect(split({places:p}).entries[0]?.problems).toEqual([]);
    }
  });
  it("folds duplicates, drops an alias without dropping its tag and preserves empty vs all-invalid", () => {
    const e = split({topic_tags:[{name:"Café",other_names:["coffee","https://example.com"]},{name:"CAFE",other_names:["café","Kaffee"]}]}).entries[0]!;
    expect(e.declaration.topic_tags).toEqual([{name:"Café",other_names:["coffee","Kaffee"]}]);
    expect(e.problems).toEqual(["topic_tags[0].other_names[1]: link", "topic_tags[1]: merged duplicate folded tag", "topic_tags[1].other_names[0]: duplicate folded name"]);
    const tooMany = split({topic_tags:Array.from({length:6},(_,i)=>({name:`Tag ${i}`,other_names:[]}))}).entries[0]!;
    expect(tooMany.declaration.topic_tags).toHaveLength(5);
    expect(tooMany.problems).toContain("topic_tags[5]: five distinct tags already kept");
    expect(split({topic_tags:[]}).entries[0]?.declaration.topic_tags).toEqual([]);
    expect(split({topic_tags:[{name:"@contact",other_names:[]}]}).entries[0]?.declaration.topic_tags).toBeUndefined();
  });
  it("keeps five valid distinct tags despite spaces, capitals, repeats and excess names", () => {
    const {entries} = split({topic_tags:[
      {name:"  Café  ",other_names:[" café ", " Coffee ", "COFFEE", "https://example.com"]},
      {name:"CAFE",other_names:["Kaffee"]},
      {name:"A",other_names:[]},
      ...["Médicament","Сон","Diarrea","Ecstasy","Excess"].map(name=>({name,other_names:[]})),
      {name:"cafe",other_names:Array.from({length:10},(_,i)=>`alias ${i}`)},
    ]});
    const tags = entries[0]!.declaration.topic_tags!;
    expect(tags.map(t=>t.name)).toEqual(["Café","Médicament","Сон","Diarrea","Ecstasy"]);
    expect(tags[0]!.other_names).toEqual(["Coffee","Kaffee",...Array.from({length:8},(_,i)=>`alias ${i}`)]);
    expect(entries[0]!.problems.join("\n")).toMatch(/trimmed surrounding whitespace/u);
    expect(entries[0]!.problems.join("\n")).toMatch(/merged duplicate folded tag/u);
    expect(entries[0]!.problems.join("\n")).toMatch(/five distinct tags/u);
    expect(entries[0]!.problems.join("\n")).toMatch(/ten distinct other names/u);
    expect(classificationProblems(entries).some(p=>p.includes("normalized:"))).toBe(true);
  });
  it("corrects a single P or F, preserves valid tags, and distinguishes clearing from malformed input", async () => {
    const calls: unknown[] = [];
    const review = new AtlasPlacementReview({ placements: new InMemoryAtlasPlacements(), now: () => new Date("2026-12-24"),
      readerPages:true, classifications:{save:async()=>{},effective:async()=>[],inspect:async()=>[],
        correctTags:async(...args)=>{calls.push(args);return true;}} });
    let changes=0;
    const unsubscribe=atlasChanges.subscribe(()=>{changes++;});
    try {
    const corrected=await review.run({action:"correct_tags",tagCorrection:{item:"F-1234",topic_tags:[{name:" Café ",other_names:["Coffee"]}]}});
    expect(corrected.ok).toBe(true);
    expect(corrected.text).toContain("without another reading");
    expect(corrected.text).toContain("no individual's name or accusation in any language");
    expect((await review.run({action:"correct_tags",tagCorrection:{item:"P-1234",topic_tags:[]}})).ok).toBe(true);
    expect((await review.run({action:"correct_tags",tagCorrection:{item:"P-1234",topic_tags:[{name:"a",other_names:[]}]}})).ok).toBe(false);
    expect(changes).toBe(2);
    } finally { unsubscribe(); }
    expect(calls).toEqual([["F-1234",[{name:"Café",other_names:["Coffee"]}],"2026-12-24T00:00:00.000Z"],
      ["P-1234",[],"2026-12-24T00:00:00.000Z"]]);
  });
  it("marks the cut field in the reviewers' list, without labelling complete reasons as cut", async () => {
    const e = split({ places: { ...places, problem: { ...places.problem, reason: "x".repeat(151) } } }).entries[0]!;
    const date = "2026-12-24T00:00:00.000Z";
    const review = new AtlasPlacementReview({ placements: new InMemoryAtlasPlacements(), now: () => new Date(date),
      readerPages: true, classifications: { save: async () => {}, effective: async () => [], inspect: async () => [{
        publication: "P-1001", findingNumber: 1, places: e.declaration.places!, topicTags: [], problems: e.problems,
        declaredAt: date, cursorDigest: "a".repeat(64)
      }, {
        publication: "P-1002", findingNumber: 1, places, topicTags: [], problems: [],
        declaredAt: date, cursorDigest: "b".repeat(64)
      }] } });
    const listed = await review.run({ action: "list_unplaced", classificationSince: "2026-12-24" });
    expect(listed.text).toContain("it shows only the beginning, not the whole original text");
    const rows = atlasPlacementsSchema.parse(listed.placements).declarations!;
    expect(rows[0]?.cutFields).toEqual(["places.problem.reason"]);
    expect(rows[0]?.problems).toEqual(["places.problem.reason: cut to 150 characters"]);
    expect(rows[1]).not.toHaveProperty("cutFields");
  });
  it("contains the exact reviewed instruction and all live keys", () => {
    expect(ATLAS_CLASSIFICATION_GUIDANCE).toHaveLength(7034);
    expect(createHash("sha256").update(ATLAS_CLASSIFICATION_GUIDANCE).digest("hex")).toBe("20fe64e83325b5e6529d6d09c76771631d226fbd25b18c676c61263550828996");
    expect(ATLAS_READER_PLACE_KEYS).toHaveLength(31);
    for (const key of ATLAS_READER_PLACE_KEYS) expect(ATLAS_CLASSIFICATION_GUIDANCE).toContain(key);
  });
});

describe("report and glance reader place storage keys", () => {
  it("keeps the exact grouped reader tree and legacy keys in both adapters and SQL", () => {
    const expected = (group: string) => READER_HEALTH.subcategories.filter(place => place.group === group)
      .map(place => place.key).sort();
    expect([...READER_PROBLEM_KEYS].sort()).toEqual(expected("problem"));
    expect([...READER_KIND_KEYS].sort()).toEqual(expected("kind"));
    expect([...new Set([...READER_PROBLEM_KEYS, ...READER_KIND_KEYS])].filter(isLegacyHealthPlace).sort())
      .toEqual(HEALTH.subcategories.map(place => place.key).sort());
    const sql = readFileSync(new URL("../packages/evidence-repository/migrations/0081_atlas_report_glance_reader_places.sql",
      import.meta.url), "utf8");
    const keys = (body: string) => [...body.matchAll(/'([a-z-]+)'/gu)].map(match => match[1]).sort();
    const problems = [...sql.matchAll(/problem_key text(?: NOT NULL)? CHECK \(problem_key IN \(([\s\S]*?)\)\)/gu)];
    expect(problems).toHaveLength(2);
    for (const group of problems) expect(keys(group[1]!)).toEqual(expected("problem"));
    expect(keys(sql.match(/kind_key text CHECK \(kind_key IN \(([\s\S]*?)\)\)/u)![1]!)).toEqual(expected("kind"));
    // Both wrapper allow-lists contain exactly the legacy Health keys.
    const old = HEALTH.subcategories.map(place => place.key).sort();
    expect(keys(sql.match(/subcategory NOT IN \(([\s\S]*?)\)/u)![1]!)).toEqual(old);
    expect(keys(sql.match(/new_row ->> 'subcategory' NOT IN \(([\s\S]*?)\)/u)![1]!)).toEqual(old);
  });
});
