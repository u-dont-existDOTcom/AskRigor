import { z } from "zod";
import { youtubeCommentDataSchema, youtubeCommentSchema, type getYoutubeComments, type YoutubeComment } from "@askrigor/sources";

export const NUMBERED_COMMENT_AUTHORS = "Author numbers group comments from the same channel in this reading only (an unknown author gets a separate number, not proof of a separate person); they start again in each new retrieval, including when a long thread is read further, and names written inside comments stay. " +
  "Count each person once within a retrieval, across its pages; never add people counts across retrievals, and use audit_youtube_video_community when video-wide counts matter.";

// Construct a fresh row schema so the provider row's retained publication
// metadata cannot be inherited by the numbered Action or runtime contract.
export const numberedYoutubeCommentSchema = z.object({
  ...youtubeCommentSchema.omit({ author_channel_id: true, author_display_name: true }).shape,
  author: z.number().int().positive(),
  author_identity_unknown: z.literal(true).optional()
}).strict();
export const numberedYoutubeCommentDataSchema = youtubeCommentDataSchema.extend({
  comments: z.array(numberedYoutubeCommentSchema)
}).strict();

type SourceEnvelope = Awaited<ReturnType<typeof getYoutubeComments>>;
export type NumberedYoutubeComment = z.output<typeof numberedYoutubeCommentSchema>;
export type NumberedYoutubeCommentData = z.output<typeof numberedYoutubeCommentDataSchema>;
export type NumberedYoutubeCommentEnvelope = Omit<SourceEnvelope, "data"> & {
  data: NumberedYoutubeCommentData | Record<string, never>;
};

/** Number the whole retrieval before any delivery page is constructed. The channel map
 * lives only in this function; neither the original rows nor the map enter the result.
 * Search results use exactly the same projection, with a fresh map for every retrieval.
 */
export function numberYoutubeCommentAuthors(result: SourceEnvelope): NumberedYoutubeCommentEnvelope {
  const byChannel = new Map<string, number>();
  let nextAuthor = 1;
  const number = (comment: YoutubeComment): NumberedYoutubeComment => {
    const channel = comment.author_channel_id;
    const unknown = channel === undefined;
    let author = unknown ? undefined : byChannel.get(channel);
    if (author === undefined) {
      author = nextAuthor++;
      if (!unknown) byChannel.set(channel, author);
    }
    // Allowlist the fields rather than spreading a source row. Preserve empty-text
    // access markers, product classification and every comment/reply link.
    return {
      ...(comment.product_class === undefined ? {} : { product_class: comment.product_class }),
      video_id: comment.video_id,
      comment_id: comment.comment_id,
      parent_id: comment.parent_id,
      top_level_comment_id: comment.top_level_comment_id,
      is_reply: comment.is_reply,
      author,
      ...(unknown ? { author_identity_unknown: true as const } : {}),
      text: comment.text,
      like_count: comment.like_count,
      published_at: comment.published_at,
      updated_at: comment.updated_at,
      ...(comment.comment_found === undefined ? {} : { comment_found: comment.comment_found }),
      ...(comment.content_read === undefined ? {} : { content_read: comment.content_read }),
      ...(comment.content_verified === undefined ? {} : { content_verified: comment.content_verified }),
      ...(comment.source_modality === undefined ? {} : { source_modality: comment.source_modality }),
      ...(comment.audio_available === undefined ? {} : { audio_available: comment.audio_available }),
      ...(comment.transcript_read === undefined ? {} : { transcript_read: comment.transcript_read })
    };
  };
  let data: NumberedYoutubeCommentEnvelope["data"] = {};
  if ("comments" in result.data && Array.isArray(result.data.comments)) {
    // Validate before the store or any measuring/rendering callback sees the rows.
    // Never expose a validation error containing a provider value.
    const clean = numberedYoutubeCommentDataSchema.safeParse({
      comments: result.data.comments.map(number),
      manifest: result.data.manifest
    });
    if (!clean.success) throw new Error("Invalid numbered YouTube comments");
    data = clean.data;
  }
  const hasComments = "comments" in data && data.comments.length > 0;
  return { ...result, data, limitations: hasComments ? [...result.limitations, NUMBERED_COMMENT_AUTHORS] : result.limitations };
}
