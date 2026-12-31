// Invented values only; no registry records are committed.
export const inventedTrialNct = "NCT00008173";
export const inventedContactName = "Contact Sentinel Quuxley";
export const inventedContactEmail = "sentinel.quuxley@example.invalid";
export const inventedContactPhone = "+1 (202) 555-0147";
export function inventedPostedTrial(numberOfOutcomes = 3, longTitles = false) {
  const firstTitle = longTitles ? "Réponse 結果 ".repeat(180) : "Intervention — première période";
  const outcomes = Array.from({ length: numberOfOutcomes }, (_, index) => {
    const groupTitles = index % 2 ? ["Follow-up of comparison", "Switch to intervention"] : [firstTitle, "Control"];
    return {
      type: index % 3 === 0 ? "SECONDARY" : "PRIMARY",
      title: ("Outcome " + (index + 1)) + (longTitles ? " Überprüfung " + "résultat طويل ".repeat(120) : ""),
      description: index === 0 ? "Functional change. Contact: " + inventedContactName + " " + inventedContactEmail + " " + inventedContactPhone : "Prespecified measure description",
      populationDescription: "People with an eligible baseline result",
      reportingStatus: "REPORTED", paramType: "NUMBER", dispersionType: "STANDARD_DEVIATION",
      timeFrame: "During the follow-up period", unitOfMeasure: index % 2 ? "Percentage of participants" : "Score",
      groups: [{ id: "OG000", title: groupTitles[0], description: "First group" }, { id: "OG001", title: groupTitles[1], description: "Second group" }],
      denoms: [{ units: "Participants", counts: [{ groupId: "OG001", value: "0" }, { groupId: "OG000", value: "821" }] }],
      classes: [{ title: "Analysis class", denoms: [{ units: "Participants", counts: [{ groupId: "OG001", value: "917" }, { groupId: "OG000", value: "821" }] }],
        categories: [
          { title: "Missing first-group measurement", measurements: [{ groupId: "OG001", value: "38.61", spread: "2.64", lowerLimit: "30.17", upperLimit: "44.33", comment: "reported" }] },
          { title: "Reverse source order", measurements: [{ groupId: "OG001", value: "42.19" }, { groupId: "OG000", value: "67.41" }] }
        ] }],
      analyses: [{ groupIds: ["OG001", "OG000"], groupDescription: "Comparison minus intervention",
        statisticalMethod: "Wald", nonInferiorityType: "OTHER", nonInferiorityComment: "Exploratory", pValue: "0.0831", pValueComment: "Two sided",
        paramType: "Risk Difference", paramValue: "-0.176", dispersionType: "STANDARD_ERROR", dispersionValue: "0.0413", ciNumSides: "TWO_SIDED",
        ciPctValue: "96.7", ciLowerLimit: "-0.238", ciUpperLimit: "-0.114", estimateComment: "Model estimate", statisticalComment: "Model assumptions stated" }]
    };
  });
  return {
    hasResults: true,
    protocolSection: {
      identificationModule: { nctId: inventedTrialNct, briefTitle: "Invented randomized crossover trial" },
      statusModule: { overallStatus: "COMPLETED", resultsFirstPostDateStruct: { date: "2023-09-18" }, lastUpdatePostDateStruct: { date: "2024-03-23" } },
      sponsorCollaboratorsModule: { responsibleParty: { type: "PRINCIPAL_INVESTIGATOR", investigatorFullName: inventedContactName }, leadSponsor: { name: "Imaginary institution" } },
      designModule: { studyType: "INTERVENTIONAL", designInfo: { allocation: "RANDOMIZED", interventionModel: "CROSSOVER", maskingInfo: { masking: "DOUBLE", whoMasked: ["PARTICIPANT", "INVESTIGATOR"] } } },
      armsInterventionsModule: { armGroups: [{ label: "First assigned arm" }, { label: "Second assigned arm" }] },
      outcomesModule: { primaryOutcomes: [{ measure: outcomes[1]?.title ?? "Unmatched", timeFrame: "During the follow-up period", description: "Prespecified measure description" }], secondaryOutcomes: [{ measure: "Registered but not posted", timeFrame: "An earlier interval" }] },
      contactsLocationsModule: { centralContacts: [{ name: inventedContactName, email: inventedContactEmail, phone: inventedContactPhone }] }
    },
    resultsSection: {
      participantFlowModule: { preAssignmentDetails: "Eligibility assessed", recruitmentDetails: "Recruitment completed",
        groups: [{ id: "FG001", title: "Assigned first" }, { id: "FG002", title: "Assigned second" }],
        periods: [{ title: "Initial assignment", milestones: [
          { type: "STARTED", achievements: [{ groupId: "FG002", numSubjects: "917" }, { groupId: "FG001", numSubjects: "821" }] },
          { type: "COMPLETED", achievements: [{ groupId: "FG001", numSubjects: "793" }, { groupId: "FG002", numSubjects: "881" }] }],
          dropWithdraws: [{ type: "Death", reasons: [{ groupId: "FG002", numSubjects: "9" }, { groupId: "FG001", numSubjects: "7" }] }] },
          { title: "Crossover", milestones: [{ type: "STARTED", achievements: [{ groupId: "FG002", numSubjects: "571" }] }],
            dropWithdraws: [{ type: "Withdrawal", reasons: [{ groupId: "FG002", numSubjects: "27" }] }] }] },
      adverseEventsModule: {
        timeFrame: "Through assigned group's follow-up",
        description: "The first group was followed for an invented longer interval; control for a shorter interval. Crossover participants may also appear in assigned groups.",
        frequencyThreshold: "7.13",
        eventGroups: [
          { id: "EG002", title: "Exposed", description: "Longest follow-up", deathsNumAffected: 17, deathsNumAtRisk: 783, seriousNumAffected: 79, seriousNumAtRisk: 783, otherNumAffected: 181, otherNumAtRisk: 783 },
          { id: "EG000", title: "Control", description: "Shortest follow-up", deathsNumAffected: 11, deathsNumAtRisk: 911, seriousNumAffected: 71, seriousNumAtRisk: 911, otherNumAffected: 217, otherNumAtRisk: 911 },
          { id: "EG001", title: "Switched", description: "Later exposure", deathsNumAtRisk: 571, seriousNumAffected: 29, seriousNumAtRisk: 571, otherNumAffected: 73, otherNumAtRisk: 571 }],
        seriousEvents: [
          { term: "Insuffisance — गंभीर", organSystem: "Organ S", assessmentType: "SYSTEMATIC_ASSESSMENT", sourceVocabulary: "Invented E", stats: [{ groupId: "EG000", numAffected: 23, numAtRisk: 911, numEvents: 49 }, { groupId: "EG002", numAffected: 31, numAtRisk: 783, numEvents: 71 }] },
          { term: "Événement tardif", organSystem: "Organ T", stats: [{ groupId: "EG001", numAffected: 37, numAtRisk: 571, numEvents: 83 }] }],
        otherEvents: [{ term: "Symptôme général", organSystem: "Organ T", stats: [{ groupId: "EG001", numAffected: 67, numAtRisk: 571, numEvents: 197 }, { groupId: "EG002", numAffected: 157, numAtRisk: 783, numEvents: 313 }] }]
      },
      outcomeMeasuresModule: { outcomeMeasures: outcomes },
      moreInfoModule: { pointOfContact: { title: inventedContactName, organization: "Example organisation", phone: inventedContactPhone, email: inventedContactEmail } }
    }
  };
}
