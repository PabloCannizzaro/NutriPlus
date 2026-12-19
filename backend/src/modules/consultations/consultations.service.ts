import crypto from "node:crypto";
import type { QueryResultRow } from "pg";
import { execute, inTransaction, rows } from "../../db/pool.js";
import { getNutritionAi } from "../../integrations/ai/nutrition-ai.js";
import { AppError, notFound } from "../../shared/app-error.js";
import { detectImageMime } from "../../storage/images.js";
import { personalizedContext, cleanText } from "./context.js";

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

interface ConsultationInput {
  userId: string;
  threadId?: string;
  requestId?: string;
  message: string;
  image?: Buffer;
}

// Client retries reuse a pair of account-scoped UUIDv8s without a schema change.
function messageId(input: ConsultationInput, role: MessageRow["role"]) {
  if (!input.requestId || input.image) return crypto.randomUUID();
  const id = crypto.createHash("sha256")
    .update(["consultation", input.userId, input.requestId.toLowerCase(), role].join(":"))
    .digest("hex");
  return [id.slice(0,8), id.slice(8,12), "8"+id.slice(13,16), "8"+id.slice(17,20), id.slice(20,32)].join("-");
}

export async function createConsultation(params: ConsultationInput) {
  const { userId, message, image } = params;
  const userMessageId = messageId(params, "user");
  const assistantMessageId = messageId(params, "assistant");
  const result = (threadId: string, answer: string) => ({
    threadId,
    mode: "consultation",
    notice: "Esta información no se agregará a tu registro diario.",
    userMessage: { id: userMessageId, role: "user", content: message, hadImage: Boolean(image) },
    assistantMessage: { id: assistantMessageId, role: "assistant", content: answer, hadImage: false }
  });

  async function replay() {
    if (!params.requestId || image) return;
    const [pair] = await rows<{thread_id:string; question:string; answer:string}>(
      `SELECT t.id AS thread_id, q.content AS question, a.content AS answer
         FROM consultation_threads t
         JOIN consultation_messages q ON q.thread_id=t.id AND q.id=$2 AND q.role='user'
         JOIN consultation_messages a ON a.thread_id=t.id AND a.id=$3 AND a.role='assistant'
        WHERE t.user_id=$1`, [userId, userMessageId, assistantMessageId]
    );
    if (!pair) return;
    if (pair.question !== message || (params.threadId && params.threadId !== pair.thread_id)) {
      throw new AppError(409, "REQUEST_CONFLICT", "El identificador ya corresponde a otra consulta.");
    }
    return result(pair.thread_id, pair.answer);
  }

  const saved = await replay();
  if (saved) return saved;
  const threadId = params.threadId ?? crypto.randomUUID();
  if (params.threadId) {
    const [thread] = await rows("SELECT id FROM consultation_threads WHERE id=$1 AND user_id=$2", [threadId,userId]);
    if (!thread) throw notFound("Conversación no encontrada");
  }
  const info = image ? detectImageMime(image) : null;
  // Do not hold a transaction open during the provider call or store partial turns.
  const context = await personalizedContext(userId, threadId, userMessageId, message);
  const answer = await getNutritionAi().consult(
    cleanText(message), image && info ? { data:image, mimeType:info.mimeType } : null, context
  );
  try {
    await inTransaction(async db => {
      if (!params.threadId) {
        await execute("INSERT INTO consultation_threads (id, user_id, title) VALUES ($1, $2, $3)",
          [threadId, userId, message.slice(0,180)], db);
      } else {
        const updated = await execute(
          "UPDATE consultation_threads SET updated_at = CURRENT_TIMESTAMP WHERE id=$1 AND user_id=$2",
          [threadId, userId], db
        );
        if (!updated.rowCount) throw notFound("Conversación no encontrada");
      }
      await execute(
        `INSERT INTO consultation_messages (id, thread_id, role, content, had_image)
         VALUES ($1,$2,'user',$3,$4), ($5,$2,'assistant',$6,FALSE)`,
        [userMessageId, threadId, message, Boolean(image), assistantMessageId, answer], db
      );
    });
  } catch (error) {
    // A concurrent retry can finish while the first request is waiting for Gemini.
    if ((error as {code?:string} | null)?.code === "23505") {
      const concurrent = await replay();
      if (concurrent) return concurrent;
    }
    throw error;
  }
  return result(threadId, answer);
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
       ORDER BY created_at ASC, role DESC LIMIT $2 OFFSET $3`,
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
