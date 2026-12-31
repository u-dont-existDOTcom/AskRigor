/** Named fields, no inferred values; group IDs are local to their own table. */
type Obj = Record<string, unknown>;
type Scalar = string | number | boolean;
const MISSING = "not posted";
const obj = (v: unknown): Obj => v !== null && typeof v === "object" && !Array.isArray(v) ? v as Obj : {};
const hasObject = (v: unknown): boolean => v !== null && typeof v === "object" && !Array.isArray(v);
const records = (v: unknown): Obj[] => Array.isArray(v) ? v.filter(hasObject).map(obj) : [];
const scalar = (v: unknown): Scalar => typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? v : MISSING;
const text = (v: unknown): string => typeof v === "string" ? v : MISSING;
const optionalText = (v: unknown): string | undefined => typeof v === "string" ? v : undefined;

/** Values from the registry's actual contact fields, not names guessed from text. */
const contactValues = (raw: unknown): string[] => {
  const protocol = obj(obj(raw).protocolSection);
  const sponsors = obj(protocol.sponsorCollaboratorsModule);
  const responsible = obj(sponsors.responsibleParty);
  const contacts = obj(protocol.contactsLocationsModule);
  const officials = records(contacts.overallOfficials);
  const locations = records(contacts.locations);
  const point = obj(obj(obj(obj(raw).resultsSection).moreInfoModule).pointOfContact);
  // An institution can appear as both a contact's name and a sponsor,
  // collaborator, or affiliation. Its public identity is not personal data.
  const organizations = new Set<string>();
  const organization = (v: unknown): void => {
    if (typeof v === "string" && v.trim()) organizations.add(v.trim().toLowerCase());
  };
  organization(obj(obj(protocol.identificationModule).organization).fullName);
  organization(obj(sponsors.leadSponsor).name);
  for (const collaborator of records(sponsors.collaborators)) organization(collaborator.name);
  organization(responsible.investigatorAffiliation);
  for (const official of officials) organization(official.affiliation);
  for (const location of locations) organization(location.facility);
  organization(point.organization);

  const values = new Set<string>();
  const add = (v: unknown, isName = false): void => {
    if (typeof v !== "string" || !v.trim()) return;
    const value = v.trim();
    if (!isName || !organizations.has(value.toLowerCase())) values.add(value);
  };
  const addPerson = (person: Obj): void => {
    // Explicit person contact fields, never arbitrary fullName or title keys.
    add(person.name, true);
    add(person.fullName, true);
    add(person.email);
    add(person.phone);
    add(person.telephone);
    add(person.fax);
  };
  add(responsible.investigatorFullName, true);
  for (const contact of records(contacts.centralContacts)) addPerson(contact);
  for (const official of officials) addPerson(official);
  for (const location of locations) {
    for (const contact of records(location.contacts)) addPerson(contact);
  }
  addPerson(point);
  // In this particular ClinicalTrials.gov field the person's name is "title".
  add(point.title, true);
  return [...values].sort((a, b) => b.length - a.length);
};
const escapeRE = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/** Only posted results are scrubbed, and only literal, known contact values.
 * Word boundaries keep short contact values from matching inside other words. */
const sanitizeClinicalTrialOutput = <T>(value: T, raw: unknown): T => {
  const known = contactValues(raw).map(contact => new RegExp(
    "(?<![\\p{L}\\p{N}])" + escapeRE(contact) + "(?![\\p{L}\\p{N}])", "gu"
  ));
  const scrub = (item: unknown): unknown => {
    if (typeof item === "string") {
      let s = item;
      for (const contact of known) s = s.replace(contact, "[contact removed]");
      return s;
    }
    if (Array.isArray(item)) return item.map(scrub);
    if (item !== null && typeof item === "object") return Object.fromEntries(
      Object.entries(item).map(([key, field]) => [key, scrub(field)])
    );
    return item;
  };
  return scrub(value) as T;
};

interface Group { id: string; title: string; description: string }
const groupsOf = (v: unknown): Group[] => records(v).map(g => ({
  id: text(g.id), title: text(g.title), description: text(g.description)
}));

/** Explicit missing cells, never assigned by position. Unmatched cells stay
 * visible as such, including duplicate/invalid source group IDs. */
const cellsByGroup = (groups: Group[], source: unknown, fields: readonly string[]): Scalar[][] => {
  const cells = records(source);
  const used = new Set<number>();
  const rows: Scalar[][] = [];
  for (const group of groups) {
    const matches = group.id === MISSING || groups.filter(g => g.id === group.id).length !== 1
      ? [] : cells.map((cell, index) => ({ cell, index })).filter(({ cell }) => cell.groupId === group.id);
    if (!matches.length) rows.push([group.title, ...fields.map(() => MISSING), group.id]);
    for (const { cell, index } of matches) {
      rows.push([matches.length > 1 ? "ambiguous duplicate cell: " + group.title : group.title, ...fields.map(f => scalar(cell[f])), group.id]);
      used.add(index);
    }
  }
  cells.forEach((cell, index) => {
    if (!used.has(index)) rows.push(["group title not posted", ...fields.map(f => scalar(cell[f])), text(cell.groupId)]);
  });
  return rows;
};

const denominatorColumns = ["group_title", "value", "group_id"] as const;
const measurementColumns = ["group_title", "value", "spread", "lower_limit", "upper_limit", "comment", "group_id"] as const;
const flowColumns = ["group_title", "participants", "units", "comment", "group_id"] as const;
const eventColumns = ["group_title", "affected", "at_risk", "events", "group_id"] as const;
const denominatorsOf = (groups: Group[], v: unknown) => records(v).map(d => ({
  units: text(d.units), cells: cellsByGroup(groups, d.counts, ["value"])
}));
const flowOf = (v: unknown) => {
  if (!hasObject(v)) return null;
  const flow = obj(v), groups = groupsOf(flow.groups);
  return {
    groups, cell_columns: flowColumns,
    pre_assignment_details: text(flow.preAssignmentDetails),
    recruitment_details: text(flow.recruitmentDetails),
    units_analyzed: text(flow.typeUnitsAnalyzed ?? flow.unitsAnalyzed),
    periods: records(flow.periods).map(period => ({
      title: text(period.title),
      milestones: records(period.milestones).map(m => ({
        type: text(m.type), comment: text(m.comment),
        cells: cellsByGroup(groups, m.achievements, ["numSubjects", "numUnits", "comment"])
      })),
      withdrawals: records(period.dropWithdraws).map(w => ({
        reason: text(w.type), cells: cellsByGroup(groups, w.reasons, ["numSubjects", "numUnits", "comment"])
      }))
    }))
  };
};
const eventRowsOf = (groups: Group[], v: unknown) => records(v).map(e => ({
  term: text(e.term), organ_system: text(e.organSystem),
  assessment_type: text(e.assessmentType), source_vocabulary: text(e.sourceVocabulary),
  notes: optionalText(e.notes), cells: cellsByGroup(groups, e.stats, ["numAffected", "numAtRisk", "numEvents"])
}));
const eventTableOf = (v: unknown) => {
  if (!hasObject(v)) return null;
  const a = obj(v), originals = records(a.eventGroups), groups = groupsOf(a.eventGroups);
  const serious = eventRowsOf(groups, a.seriousEvents), other = eventRowsOf(groups, a.otherEvents);
  if (!groups.length && !serious.length && !other.length && a.timeFrame === undefined &&
      a.description === undefined && a.frequencyThreshold === undefined) return null;
  return {
    time_frame: text(a.timeFrame), frequency_threshold: scalar(a.frequencyThreshold), description: text(a.description),
    group_total_columns: ["affected", "at_risk"] as const, event_cell_columns: eventColumns,
    groups: groups.map((g, index) => {
      const r = originals[index] ?? {};
      return { ...g,
        deaths: [scalar(r.deathsNumAffected), scalar(r.deathsNumAtRisk)],
        serious: [scalar(r.seriousNumAffected), scalar(r.seriousNumAtRisk)],
        other: [scalar(r.otherNumAffected), scalar(r.otherNumAtRisk)]
      };
    }),
    serious_organ_systems: [...new Set(serious.map(row => row.organ_system))],
    other_organ_systems: [...new Set(other.map(row => row.organ_system))],
    serious_events: serious, other_events: other
  };
};

// Preserve the posted analysis estimate, interval, method and comments.
const analysisFields = {
  groupDescription: "group_description", nonInferiorityType: "non_inferiority_type",
  nonInferiorityComment: "non_inferiority_comment", pValue: "p_value",
  pValueComment: "p_value_comment", statisticalMethod: "statistical_method",
  statisticalComment: "statistical_comment", paramType: "param_type", paramValue: "param_value",
  dispersionType: "dispersion_type", dispersionValue: "dispersion_value",
  ciNumSides: "ci_num_sides", ciPctValue: "ci_pct_value", ciLowerLimit: "ci_lower_limit",
  ciUpperLimit: "ci_upper_limit", ciLowerLimitComment: "ci_lower_limit_comment",
  ciUpperLimitComment: "ci_upper_limit_comment", estimateComment: "estimate_comment",
  otherAnalysis: "other_analysis"
} as const;
const outcomeOf = (outcome: Obj, index: number) => {
  const groups = groupsOf(outcome.groups);
  const classes = records(outcome.classes).map(cls => ({
    title: text(cls.title),
    denominators: denominatorsOf(groups, cls.denoms),
    categories: records(cls.categories).map(category => ({
      title: text(category.title),
      cells: cellsByGroup(groups, category.measurements, ["value", "spread", "lowerLimit", "upperLimit", "comment"])
    }))
  }));
  return {
    number: index + 1,
    title: text(outcome.title), type: text(outcome.type), time_frame: text(outcome.timeFrame),
    unit: text(outcome.unitOfMeasure), measure_kind: text(outcome.paramType),
    dispersion_type: text(outcome.dispersionType), calculate_percent: scalar(outcome.calculatePct),
    reporting_status: text(outcome.reportingStatus),
    row_count: classes.reduce((sum, cls) => sum + cls.categories.length, 0),
    description: text(outcome.description), population: text(outcome.populationDescription),
    groups, denominator_columns: denominatorColumns, measurement_columns: measurementColumns,
    denominators: denominatorsOf(groups, outcome.denoms), classes,
    analyses: records(outcome.analyses).map(analysis => ({
      groups: (Array.isArray(analysis.groupIds) ? analysis.groupIds : []).map(id => ({
        id: text(id),
        title: groups.filter(g => g.id === id).length === 1
          ? groups.find(g => g.id === id)!.title : "group title not posted"
      })),
      ...Object.fromEntries(Object.entries(analysisFields).flatMap(([from, to]) =>
        Object.hasOwn(analysis, from) ? [[to, scalar(analysis[from])]] : []))
    }))
  };
};

export type PostedTrialOutcome = ReturnType<typeof outcomeOf>;
export type PostedTrialEvent = ReturnType<typeof eventRowsOf>[number];

const projection = (raw: unknown) => {
  const record = obj(raw), protocol = obj(record.protocolSection), status = obj(protocol.statusModule);
  const design = obj(obj(protocol.designModule).designInfo), masking = obj(design.maskingInfo);
  const results = obj(record.resultsSection);
  const outcomes = records(obj(results.outcomeMeasuresModule).outcomeMeasures).map(outcomeOf);
  const adverse = eventTableOf(results.adverseEventsModule), flow = flowOf(results.participantFlowModule);
  const postedStatus: "posted" | "none" | "unavailable" =
    outcomes.length > 0 || (adverse !== null && (adverse.groups.length > 0 || adverse.serious_events.length > 0 || adverse.other_events.length > 0))
      ? "posted" : record.hasResults === true ? "unavailable" : "none";
  return {
    status: postedStatus,
    metadata: {
      results_first_posted: text(obj(status.resultsFirstPostDateStruct).date),
      last_updated: text(obj(status.lastUpdatePostDateStruct).date ?? status.lastUpdateSubmitDate),
      responsible_party_type: text(obj(obj(protocol.sponsorCollaboratorsModule).responsibleParty).type),
      audited: false
    },
    design: {
      allocation: text(design.allocation), model: text(design.interventionModel ?? design.observationalModel),
      model_description: text(design.interventionModelDescription),
      masking: text(masking.masking), masking_description: text(masking.maskingDescription),
      who_masked: Array.isArray(masking.whoMasked) ? masking.whoMasked.map(text) : [],
      registered_arms: records(obj(protocol.armsInterventionsModule).armGroups).length,
      event_groups: adverse?.groups.length ?? 0,
      participant_flow_groups: flow?.groups.length ?? 0
    },
    participant_flow: flow, adverse_events: adverse, outcomes,
    limitations_and_caveats: optionalText(obj(results.limitationsAndCaveatsModule).description)
  };
};
export type PostedTrialResults = ReturnType<typeof projection>;

/** Individually fetched trial only; no provider record leaves the source package. */
export const projectPostedTrialResults = (raw: unknown): PostedTrialResults =>
  sanitizeClinicalTrialOutput(projection(raw), raw);
