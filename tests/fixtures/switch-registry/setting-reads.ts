export const diagnostic = "ASKRIGOR_RESEARCH_PLANNER";
export const videoSearch = process.env["YOUTUBE_API_KEY"];
declare function requiredSecret(name: string): string;
export const configured = requiredSecret("FIXTURE_SECRET");
