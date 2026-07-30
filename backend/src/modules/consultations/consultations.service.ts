import crypto from "node:crypto";
import type { QueryResultRow } from "pg";
import { execute, rows } from "../../db/pool.js";
import { getNutritionAi } from "../../integrations/openai/nutrition-ai.js";
import { notFound } from "../../shared/app-error.js";
import { detectImageMime } from "../../storage/images.js";
import { getDashboard } from "../dashboard/dashboard.service.js";
import { nutritionContext } from "../meals/meals.service.js";

interface ThreadRow extends QueryResultRow {
  id: string;
  title: string;
  created_at: Date;
  updated_at: Date;
}

interface MessageRow extends QueryResultRow {
  id: string;
  thread_id: string;
  role: "user" | "assistant";
  content: string;
  had_image: boolean;
  created_at: Date;
}

async function ensureThread(userId: string, threadId: string | undefined, message: string): Promise<string> {
  if (threadId) {
    const existing = await rows<QueryResultRow & { id: string }>(
      "SELECT id FROM consultation_threads WHERE id = $1 AND user_id = $2",
      [threadId, userId]
    );
    if (!existing[0]) throw notFound("Conversación no encontrada");
    return threadId;
  }
  const id = crypto.randomUUID();
  await execute(
    "INSERT INTO consultation_threads (id, user_id, title) VALUES ($1, $2, $3)",
    [id, userId, message.slice(0, 180)]
  );
  return id;
}

export async function createConsultation(params: {
  userId: string;
  threadId?: string;
  message: string;
  image?: Buffer;
}) {
  const threadId = await ensureThread(params.userId, params.threadId, params.message);
  const imageInfo = params.image ? detectImageMime(params.image) : null;
  const userMessageId = crypto.randomUUID();
  await execute(
    `INSERT INTO consultation_messages (id, thread_id, role, content, had_image)
     VALUES ($1, $2, 'user', $3, $4)`,
    [userMessageId, threadId, params.message, Boolean(params.image)]
  );
  const dashboard = await getDashboard(params.userId);
  const context = await nutritionContext(params.userId);
  context.remaining = dashboard.remaining;
  const answer = await getNutritionAi().consult(
    params.message,
    params.image && imageInfo
      ? { data: params.image, mimeType: imageInfo.mimeType }
      : null,
    context
  );
  const assistantMessageId = crypto.randomUUID();
  await execute(
    `INSERT INTO consultation_messages (id, thread_id, role, content, had_image)
     VALUES ($1, $2, 'assistant', $3, FALSE)`,
    [assistantMessageId, threadId, answer]
  );
  await execute(
    "UPDATE consultation_threads SET updated_at = CURRENT_TIMESTAMP WHERE id = $1",
    [threadId]
  );
  return {
    threadId,
    mode: "consultation",
    notice: "Esta información no se agregará a tu registro diario.",
    userMessage: {
      id: userMessageId,
      role: "user",
      content: params.message,
      hadImage: Boolean(params.image)
    },
    assistantMessage: {
      id: assistantMessageId,
      role: "assistant",
      content: answer,
      hadImage: false
    }
  };
}

export async function listConsultations(
  userId: string,
  options: { threadId?: string; limit: number; offset: number }
) {
  if (options.threadId) {
    const thread = await rows<ThreadRow>(
      `SELECT id, title, created_at, updated_at
       FROM consultation_threads WHERE id = $1 AND user_id = $2`,
      [options.threadId, userId]
    );
    if (!thread[0]) throw notFound("Conversación no encontrada");
    const messages = await rows<MessageRow>(
      `SELECT id, thread_id, role, content, had_image, created_at
       FROM consultation_messages WHERE thread_id = $1
       ORDER BY created_at ASC LIMIT $2 OFFSET $3`,
      [options.threadId, options.limit, options.offset]
    );
    return {
      ...mapThread(thread[0]),
      messages: messages.map(mapMessage)
    };
  }
  const threads = await rows<ThreadRow>(
    `SELECT id, title, created_at, updated_at
     FROM consultation_threads WHERE user_id = $1
     ORDER BY updated_at DESC LIMIT $2 OFFSET $3`,
    [userId, options.limit, options.offset]
  );
  return threads.map(mapThread);
}

const mapThread = (thread: ThreadRow) => ({
  id: thread.id,
  title: thread.title,
  createdAt: thread.created_at.toISOString(),
  updatedAt: thread.updated_at.toISOString()
});

const mapMessage = (message: MessageRow) => ({
  id: message.id,
  role: message.role,
  content: message.content,
  hadImage: Boolean(message.had_image),
  createdAt: message.created_at.toISOString()
});
