const STUDY_IDENTIFIER = new RegExp(
  "^(?:(?:https?://(?:dx\\.)?doi\\.org/|doi:\\s*)?10\\.\\d{4,9}/\\S+" +
    "|(?:pmid:?\\s*)?\\d{1,9}" +
    "|(?:pmcid:?\\s*)?pmc\\d{1,9}" +
    "|nct\\d{8})$",
  "iu"
);
export const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/u;

/** Same mixed-source discriminator used by findings cards and private storage. */
export function isYouTubeVideoId(value: string): boolean {
  return YOUTUBE_VIDEO_ID.test(value) && !STUDY_IDENTIFIER.test(value);
}

export function isSourceIdentifier(value: string): boolean {
  return STUDY_IDENTIFIER.test(value) || YOUTUBE_VIDEO_ID.test(value);
}
