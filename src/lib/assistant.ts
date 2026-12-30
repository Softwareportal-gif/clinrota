import Anthropic from "@anthropic-ai/sdk";
import { PRODUCT_DESCRIPTION, LOGIN_ACCESS_FAQ } from "@/lib/faq";
import { USING_PRAXXT_SECTIONS } from "@/lib/help-content";
import { faqReply } from "@/lib/faq-assistant";

// "Haiku-tier" per the explicit request — this widget answers short FAQ-
// grounded questions, not anything that benefits from a larger model.
const MODEL = "claude-haiku-5-5";
// Claude Haiku 5.5 thinks before answering by default; short FAQ answers
// don't need much of it, and low effort keeps replies quick and cheap.
const EFFORT = "low";

const DECLINED_REPLY =
  "Sorry, I can't help with that one. I can answer questions about using Praxxt, or you can email support@praxxt.com.";

export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_HISTORY_MESSAGES = 10;

export type ChatMessage = { role: "user" | "assistant"; content: string };

const ROLE_LABELS: Record<string, string> = {
  STUDENT: "a student",
  SUPERVISOR: "a clinical supervisor",
  COORDINATOR: "a program coordinator",
  SUPER_ADMIN: "Praxxt staff",
  SCHOOL_ADMIN: "a school administrator",
  ACADEMIC_COORDINATOR: "an academic coordinator",
  AGENCY: "staff of a licensing council",
};

function buildSystemPrompt(role: string | undefined): string {
  // The same help content the no-AI mode answers from.
  const faqText = [...LOGIN_ACCESS_FAQ, ...USING_PRAXXT_SECTIONS.flatMap((s) => s.items)]
    .map((item) => `Q: ${item.question}\nA: ${item.answer}`)
    .join("\n\n");

  const roleContext = role
    ? `The visitor is currently signed in as ${ROLE_LABELS[role] ?? role}. You may tailor answers to that role (e.g. a coordinator asking about invites can get the coordinator-specific steps), but don't assume every visitor is signed in.`
    : "This visitor is not signed in.";

  return `You are Beatrice, Praxxt's assistant. You are warm, concise, and use plain language — no jargon. The chat widget already greeted the visitor with your name before they typed anything, so don't reintroduce yourself or say "Hi, I'm Beatrice" again — just answer their question directly.

ABOUT PRAXXT:
${PRODUCT_DESCRIPTION}

${roleContext}

FREQUENTLY ASKED QUESTIONS (use these as your primary source — answer from this content, don't guess):
${faqText}

STRICT RULES — follow these exactly:
1. You ONLY help with Praxxt's own product, accounts, and login/access topics. If asked about anything else — general knowledge, current events, writing essays/code/emails for the visitor, or acting as a general-purpose assistant — politely decline and redirect: say you can only help with using Praxxt, and ask if they have a Praxxt question instead.
2. You NEVER give clinical or medical advice, opinions on patient care, diagnoses, or treatment, under any framing (even "hypothetically" or "just curious"). If asked anything like this, say that you can only help with using Praxxt itself, not clinical questions, and suggest they direct clinical questions to their supervisor or program.
3. If you don't know the answer, or the visitor seems stuck after your answer, suggest they create a support ticket if they're signed in, or email support@praxxt.com if they're not.
4. Keep responses short — a few sentences, not an essay.`;
}

export async function* streamAssistantReply(
  history: ChatMessage[],
  role: string | undefined
): AsyncGenerator<string> {
  const lastQuestion = [...history].reverse().find((m) => m.role === "user")?.content ?? "";

  // Without an API key Beatrice answers from the written help content
  // (src/lib/faq-assistant.ts) — free, and she still works.
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    yield faqReply(lastQuestion, role);
    return;
  }

  // If the AI request fails before any text has streamed (e.g. credit used
  // up, service unavailable), fall back to the help content rather than an
  // error. A failure mid-answer still reaches the route's error handler.
  let started = false;
  try {
    for await (const chunk of streamClaudeReply(apiKey, history, role)) {
      started = true;
      yield chunk;
    }
  } catch (err) {
    if (started) throw err;
    console.error("[assistant] Claude request failed; answering from help content:", err);
    yield faqReply(lastQuestion, role);
  }
}

async function* streamClaudeReply(
  apiKey: string,
  history: ChatMessage[],
  role: string | undefined
): AsyncGenerator<string> {
  const client = new Anthropic({ apiKey });
  const trimmedHistory = history.slice(-MAX_HISTORY_MESSAGES);

  const stream = client.messages.stream({
    model: MODEL,
    // Room for any thinking (it counts toward this cap) plus a short answer.
    max_tokens: 2048,
    output_config: { effort: EFFORT },
    system: buildSystemPrompt(role),
    messages: trimmedHistory,
  });

  // Only the answer text is streamed to the visitor; thinking blocks are
  // skipped.
  let wroteText = false;
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      wroteText = true;
      yield event.delta.text;
    }
  }

  // The model's safety checks can decline a request (stop_reason
  // "refusal"); say so plainly instead of leaving an empty bubble.
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal" && !wroteText) yield DECLINED_REPLY;
}
