import { randomUUID } from "node:crypto";
import { aiBucket, AI_LIMITS } from "../docs/ai-policy.js";
import { parseStudySet, studySetPrompt } from "../docs/generator.js";
import { aiUsageStore } from "./ai-usage.js";
import { tutoringPrompt } from "./ai-prompts.js";
import { firebaseAccount } from "./billing.js";
import { walletStore } from "./cram-store.js";
import { verifiedPlan } from "./entitlements.js";
import { privateHeaders, sessions } from "./security.js";

export const aiBodyLimit = 512 * 1024;
const unavailable = "Lernvane AI is unavailable right now. Please try again later.";
const identityPrompt = "You are Lernvane AI, a study assistant. Refer to yourself as Lernvane AI.";
const outputLimits = { quiz: 4096, tutor: 2048, writing: 4096 };
const groqEndpoint = "https://api.groq.com/openai/v1/chat/completions";
const freeModelEndpoint = "https://freemodel.in/v1/chat/completions";
const groqModels = [
  "llama-3.3-70b-versatile",
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "qwen/qwen3-32b",
  "llama-3.1-8b-instant",
];
const defaultModels = [
  "deepseek-v4-flash",
  "qwen3.8-flash",
  "glm-5.3-flash",
  "deepseek-v4.1-flash-1017",
];
const nonChatModel = /(whisper|tts|orpheus|playai|guard|safeguard|embed|rerank|moderation)/i;
const discoveredCache = new Map();

function pickChatModel(ids, tried) {
  const candidates = ids.filter((id) => typeof id === "string" && id && !nonChatModel.test(id) && !tried.has(id));
  if (!candidates.length) return null;
  const preferred = candidates.find((id) => /(llama|gpt-oss|qwen|deepseek|kimi|gemini|glm)/i.test(id));
  return preferred || candidates[0];
}

async function discoverModel(endpoint, key, signal, fetcher, tried) {
  const cached = discoveredCache.get(endpoint);
  if (cached && cached.expiresAt > Date.now() && !tried.has(cached.model)) return cached.model;
  try {
    const response = await fetcher(endpoint.replace(/\/chat\/completions$/, "/models"), {
      method: "GET",
      redirect: "error",
      headers: { Authorization: "Bearer " + key },
      signal,
    });
    if (!response.ok) return null;
    const data = await response.json();
    const ids = Array.isArray(data?.data) ? data.data.map((m) => m?.id) : [];
    const model = pickChatModel(ids, tried);
    if (model) discoveredCache.set(endpoint, { model, expiresAt: Date.now() + 600_000 });
    return model;
  } catch {
    return null;
  }
}

function providerConfig(env, key) {
  const custom = env.CRAMLY_AI_BASE_URL?.trim();
  const isGroq = custom ? custom.includes("groq.com") : key.startsWith("gsk_");
  let endpoint = isGroq ? groqEndpoint : freeModelEndpoint;
  if (custom) {
    const parsed = new URL(custom);
    if (parsed.protocol !== "https:") throw Error("Invalid AI endpoint");
    endpoint = parsed.pathname.endsWith("/chat/completions")
      ? parsed.toString()
      : parsed.toString().replace(/\/+$/, "") + "/chat/completions";
  }
  const configured = env.CRAMLY_AI_MODEL?.trim();
  const defaults = isGroq ? groqModels : defaultModels;
  const models = [...new Set(configured ? [configured, ...defaults] : defaults)];
  return { endpoint, models };
}
const failures = {
  provider_timeout: [504, "Lernvane AI took too long to respond. Please retry."],
  provider_rejected: [502, "Lernvane AI is unavailable because the provider rejected the request. Please retry."],
  provider_unreachable: [502, "Lernvane AI could not reach the provider. Please retry."],
  provider_invalid_output: [502, "Lernvane AI did not return a complete response. Please retry."],
  server_error: [503, unavailable],
};
const quotaErrors = {
  daily: "Daily Lernvane AI limit reached. It resets at midnight UTC.",
  burst: "Too many Lernvane AI requests. Wait up to 60 seconds and try again.",
  budget: "Lernvane AI has reached this month’s shared capacity. Local generation is still available.",
};
const json = (data, status = 200) =>
  Response.json(data, { status, headers: privateHeaders() });
const bounded = (value, limit) => typeof value === "string" && value.length <= limit;

async function requestData(request) {
  let bytes = 0;
  let raw = "";
  const decoder = new TextDecoder();
  for await (const chunk of request.body ?? []) {
    bytes += chunk.byteLength;
    if (bytes > aiBodyLimit) return null;
    raw += decoder.decode(chunk, { stream: true });
  }
  return JSON.parse(raw + decoder.decode());
}

export async function handleAI(request, env = process.env, deps = {}) {
  if (request.method !== "POST") return json({ error: "POST required." }, 405);
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  ) return json({ error: "Use Lernvane to access AI." }, 403);
  const session = await sessions(request, env);
  if (!session.site) return json({ error: "Sign in to Lernvane to use AI." }, 403);

  let body;
  try {
    body = await requestData(request);
  } catch {
    return json({ error: "Invalid study request." }, 400);
  }
  if (!body) return json({ error: "Invalid or oversized study request." }, 400);
  const { kind, notes, difficulty, weakTopics = [], context, message } = body;
  const bucket = aiBucket(kind);
  if (kind !== "usage" && !bucket)
    return json({ error: "Invalid study tool." }, 400);
  if (bucket === "quiz" && (
    !bounded(notes, 60000) || !notes.trim() ||
    !Array.isArray(weakTopics) || weakTopics.length > 5 ||
    !weakTopics.every((topic) => bounded(topic, 200))
  )) return json({ error: "Invalid study notes." }, 400);
  if (bucket && bucket !== "quiz" && (
    !bounded(context, 60000) || !bounded(message, 12000) ||
    !(context.trim() || message.trim())
  )) return json({ error: "Invalid study request." }, 400);

  const requestId = randomUUID();
  const fail = (code, providerStatus, providerError) => {
    console.warn("Lernvane AI request failed", {
      requestId,
      kind,
      code,
      ...(providerStatus === undefined ? {} : { providerStatus }),
      ...(providerError ? { providerError } : {}),
    });
    const [status, error] = failures[code];
    return json({ error, code, requestId }, status);
  };
  let account = "guest";
  const auth = request.headers.get("authorization");
  if (auth !== null) {
    try {
      const token = auth.match(/^Bearer (\S{1,8192})$/)?.[1];
      if (!token || !env.VITE_FIREBASE_PROJECT_ID) throw Error();
      account = await (deps.verify ?? firebaseAccount)(token, env.VITE_FIREBASE_PROJECT_ID);
    } catch {
      return json({ error: "Sign in again to use your account’s AI allowance." }, 401);
    }
  }

  const key = env.CRAMLY_AI_API_KEY?.trim();
  const budget = Number(env.CRAMLY_AI_MONTHLY_TOKENS ?? 1_000_000);
  if (!key || !env.CRAMLY_DATABASE_URL || !Number.isSafeInteger(budget) || budget <= 0 || budget > 1_000_000_000)
    return fail("server_error");
  try {
    const store = deps.usage ?? aiUsageStore(env);
    let plan = account === "guest" ? "free" : await (
      deps.plan ?? ((req, id) => verifiedPlan(req, id, env, undefined, walletStore(env)))
    )(request, account);
    if (plan === "free" && session.pro && account !== "guest" && session.account === account) plan = "pro";
    if (kind === "usage") return json({ remaining: await store.remaining(account, plan) });

    const limit = AI_LIMITS[plan][bucket];
    if (limit === 0) return json({ error: "This tool requires Lernvane Pro." }, 403);
    if (kind === "teacher-practice" && plan !== "max")
      return json({ error: "This tool requires Lernvane Max." }, 403);

    const items = plan === "free" ? 8 : 20;
    const prompt = bucket === "quiz"
      ? studySetPrompt(notes, items, difficulty, weakTopics)
      : tutoringPrompt(kind, context, message);
    const maxTokens = outputLimits[bucket];
    // Reserve a conservative UTF-8 input estimate plus the full output ceiling.
    const estimatedTokens = Buffer.byteLength(prompt + identityPrompt) + maxTokens + 128;
    const reservation = await store.reserve(account, bucket, limit, estimatedTokens, budget);
    if (!reservation.id)
      return json({ error: quotaErrors[reservation.reason] ?? unavailable }, 429);

    let tokens = null;
    let output;
    let failure = "provider_unreachable";
    let providerStatus;
    let providerError;
    const extendedWriting = kind === "guide" || kind === "essay";
    const signal = AbortSignal.timeout(extendedWriting ? 30_000 : 18_000);
    const { endpoint, models } = providerConfig(env, key);
    const cached = discoveredCache.get(endpoint);
    const queue = [
      ...(cached && cached.expiresAt > Date.now() && !env.CRAMLY_AI_MODEL?.trim() ? [cached.model] : []),
      ...models,
    ];
    const tried = new Set();
    let discovered = false;
    const fetcher = deps.fetch ?? fetch;
    for (let i = 0; i < queue.length; i++) {
      const model = queue[i];
      if (tried.has(model)) continue;
      tried.add(model);
      if (signal.aborted) {
        failure = "provider_timeout";
        break;
      }
      let response;
      try {
        response = await fetcher(endpoint, {
          method: "POST",
          redirect: "error",
          headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: identityPrompt },
              { role: "user", content: prompt },
            ],
            max_tokens: maxTokens,
          }),
          signal,
        });
      } catch {
        if (signal.aborted) {
          failure = "provider_timeout";
          break;
        }
        failure = "provider_unreachable";
        continue;
      }
      providerStatus = response.status;
      if (response.status === 429 || response.status === 401 || response.status === 403) tokens = 0;
      if (response.ok) {
        failure = "provider_invalid_output";
        providerError = undefined;
        try {
          const data = await response.json();
          const reported = data?.usage?.total_tokens;
          if (Number.isInteger(reported) && reported > 0 && reported <= 1_000_000)
            tokens = reported;
          const choice = data?.choices?.[0];
          const text = choice?.message?.content;
          const incomplete = extendedWriting &&
            ["length", "content_filter"].includes(choice?.finish_reason);
          if (!incomplete && typeof text === "string" && text.trim()) {
            output = bucket === "quiz"
              ? { ...parseStudySet(text, items, notes), source: "cloud" }
              : { text };
            break;
          }
        } catch {
          if (signal.aborted) {
            failure = "provider_timeout";
            break;
          }
          output = undefined;
        }
      } else {
        failure = response.status === 408 || response.status === 504
          ? "provider_timeout" : "provider_rejected";
        try {
          const detail = await response.json();
          const code = detail?.error?.code || detail?.error?.type;
          if (typeof code === "string" && code.trim()) providerError = code.trim().slice(0, 64);
        } catch {
          /* Non-JSON upstream error bodies are not logged verbatim. */
        }
        if (response.status === 401 || response.status === 403) break;
        if (response.status === 404 && !discovered && i === queue.length - 1) {
          discovered = true;
          const nextModel = await discoverModel(endpoint, key, signal, fetcher, tried);
          if (nextModel) queue.push(nextModel);
        }
      }
    }
    await store.settle(reservation.id, !!output, tokens);
    return output ? json(output) : fail(failure, providerStatus, providerError);
  } catch {
    return fail("server_error");
  }
}
