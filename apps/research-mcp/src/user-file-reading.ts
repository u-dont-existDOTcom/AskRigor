import { z } from "zod";

// This is a caller's account, not a receipt kind or a member of receipt depth ordering.
export const USER_FILE_READING = "user_file" as const;
export const userFileDepthSchema = z.enum(["full_text_read", "partial_text", "abstract_only"]);
export const userFileReadingSchema = z.object({
  source: z.string(),
  name: z.string(),
  depth: userFileDepthSchema,
  registered_title: z.string(),
  shown: z.literal(false)
}).strict();
export type UserFileReading = z.output<typeof userFileReadingSchema>;
export const USER_FILE_DEPTH_WORDS = {
  full_text_read: "Full article",
  partial_text: "Part of the text",
  abstract_only: "Abstract"
} as const;
export function userFileReadingWords(reading: UserFileReading): string {
  return USER_FILE_DEPTH_WORDS[reading.depth] +
    " read in this chat from your file (the AI's own account; AskRigor didn't see the file). " +
    "For your file, AskRigor confirmed only that this DOI exists: " + reading.registered_title + ".";
}
