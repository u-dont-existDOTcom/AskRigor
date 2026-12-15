// A fake source file for tests/switch-registry.test.ts: it reads a setting that neither list of docs/switches.json has.
// (A name in a comment, such as ASKRIGOR_ONLY_IN_A_COMMENT, is not read.)
export const fakeSwitch = process.env.ASKRIGOR_NOT_IN_THE_REGISTRY === "on";
