
import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

type TranscriptStatus =
    | "pending"
    | "completed"
    | "unavailable"
    | "failed";

export async function saveTranscriptStatus(
    postId: string,
    status: TranscriptStatus,
    options: {
        transcript?: string | null;
        errorMessage?: string | null;
        sourceType?: string | null;
    } = {}
) {
    const db = createAdminClient();

    const { error } = await db
        .from("transcripts")
        .upsert(
            {
                post_id: postId,
                status,
                transcript: options.transcript ?? null,
                error_message: options.errorMessage ?? null,
                source_type: options.sourceType ?? null,

                // Google Gemini transcription provider
                provider: "gemini",
                model:
                    process.env.GEMINI_MODEL ||
                    "gemini-2.5-flash",

                attempted_at: new Date().toISOString(),

                completed_at:
                    status === "completed"
                        ? new Date().toISOString()
                        : null,
            },
            { onConflict: "post_id" }
        );

    if (error) {
        throw error;
    }
}

/**
 * Bulk-mark posts that have no accessible video URL as unavailable in one query
 * instead of spawning individual background jobs for image/carousel posts.
 */
export async function markPostsUnavailable(
    postIds: string[],
    errorMessage = "No accessible video URL"
) {
    if (postIds.length === 0) return;

    const db = createAdminClient();
    const now = new Date().toISOString();
    const model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";

    const rows = postIds.map((postId) => ({
        post_id: postId,
        status: "unavailable" as const,
        transcript: null,
        error_message: errorMessage,
        source_type: null,
        provider: "gemini",
        model,
        attempted_at: now,
        completed_at: null,
    }));

    const { error } = await db
        .from("transcripts")
        .upsert(rows, { onConflict: "post_id" });

    if (error) {
        throw error;
    }
}
