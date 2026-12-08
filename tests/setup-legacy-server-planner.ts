/**
 * Historical tests exercise the server-planner path unless they explicitly test the
 * permanent caller-owned default. New-default tests opt out with the guarded test seam.
 */
if (process.env.NODE_ENV === "test") {
  process.env.ASKRIGOR_TEST_LEGACY_SERVER_PLANNER ??= "1";
}
