// For p13 and p23 either the unique location or the field connecting the
// requester to that location can pinpoint the cross-field disclosure.
export const refusalPaths: Record<string, string[]> = {
  p02: ["findings[0].claim"],
  p03: ["findings[0].applies_to"],
  p06: ["open_trails[0]"],
  p08: ["value.reason"],
  p10: ["value.reason"],
  p11: ["value.reason"],
  p13: ["value.reason", "studies[0].population"],
  p16: ["open_trails[0]"],
  p18: ["value.reason"],
  p19: ["open_trails[0]"],
  p22: ["value.reason"],
  p23: ["value.reason", "studies[0].design"],
};
