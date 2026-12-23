import { GoogleGenAI } from "@google/genai";

export const MAX_MESSAGE_LENGTH = 16000;
export const MAX_HISTORY_MESSAGES = 40;
export const ALLOWED_TOOLS = new Set(["think", "search", "image"]);

const FALLBACK_FAST_MODEL = "gemini-2.5-flash";
const FALLBACK_THINKING_MODEL = "gemini-2.5-pro";

const SARA_SYSTEM_INSTRUCTION = [
  "You are Sara, a calm, warm, and clear AI assistant.",
  "Keep replies helpful, natural, and concise unless the user asks for depth.",
  "Format responses so they render cleanly in a lightweight rich-text view:",
  "- Use plain paragraphs separated by blank lines.",
  "- Use **bold** sparingly for emphasis.",
  "- Use `inline code` for short code snippets, commands, or expressions.",
  "- Use lines starting with '• ' for bullet points.",
  "- Avoid markdown headings (#), tables, or HTML tags.",
].join("\n");

export class ApiError extends Error {
  constructor(message, statusCode = 500, code = "INTERNAL_ERROR") {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function getModelConfig() {
  const fastModelId = process.env.DEFAULT_MODEL?.trim() || FALLBACK_FAST_MODEL;
  const thinkingModelId =
    process.env.THINKING_MODEL?.trim() || FALLBACK_THINKING_MODEL;
  const extraAllowed = (process.env.ALLOWED_MODELS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return { fastModelId, thinkingModelId, extraAllowed };
}

export function getAvailableModels() {
  const { fastModelId, thinkingModelId } = getModelConfig();
  return [
    {
      id: "fast",
      name: "Sara Fast",
      description: "Quick, everyday answers",
      provider: "gemini",
      modelId: fastModelId,
      supportsThinking: false,
      supportsSearch: true,
    },
    {
      id: "thinking",
      name: "Sara Thinking",
      description: "Slower, reasons it through",
      provider: "gemini",
      modelId: thinkingModelId,
      supportsThinking: true,
      supportsSearch: true,
    },
  ];
}

export function getProviders() {
  return [
    {
      id: "gemini",
      name: "Google Gemini",
      enabled: true,
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    },
    {
      id: "openai",
      name: "OpenAI",
      enabled: false,
      configured: Boolean(process.env.OPENAI_API_KEY?.trim()),
    },
    {
      id: "anthropic",
      name: "Anthropic Claude",
      enabled: false,
      configured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    },
  ];
}

function resolveProvider(requestedProvider) {
  const normalized = (requestedProvider || "gemini").trim().toLowerCase();
  const providerId = normalized === "claude" ? "anthropic" : normalized;

  if (providerId === "openai" || providerId === "anthropic") {
    throw new ApiError(
      `Provider '${providerId}' is not enabled yet. Use 'gemini' for now.`,
      501,
      "PROVIDER_NOT_IMPLEMENTED",
    );
  }

  if (providerId !== "gemini") {
    throw new ApiError(
      `Unsupported provider '${providerId}'.`,
      400,
      "UNSUPPORTED_PROVIDER",
    );
  }

  return providerId;
}

function resolveModel(requestedModel) {
  const models = getAvailableModels();
  const { extraAllowed } = getModelConfig();

  if (!requestedModel) {
    return models[0];
  }

  if (typeof requestedModel !== "string") {
    throw new ApiError("Field 'model' must be a string.", 400, "INVALID_MODEL");
  }

  const trimmed = requestedModel.trim();
  const matchedPreset = models.find(
    (entry) => entry.id === trimmed || entry.modelId === trimmed,
  );
  if (matchedPreset) {
    return matchedPreset;
  }

  if (extraAllowed.includes(trimmed)) {
    return {
      id: trimmed,
      name: trimmed,
      description: "Custom configured Gemini model",
      provider: "gemini",
      modelId: trimmed,
      supportsThinking: true,
      supportsSearch: true,
    };
  }

  throw new ApiError(
    `Model '${trimmed}' is not available. Check GET /api/models for supported values.`,
    400,
    "INVALID_MODEL",
  );
}

function normalizeRole(rawRole) {
  if (typeof rawRole !== "string") return null;
  const role = rawRole.trim().toLowerCase();
  if (role === "user") return "user";
  if (role === "sara" || role === "assistant" || role === "model") {
    return "model";
  }
  return null;
}

function normalizeHistory(rawHistory) {
  if (rawHistory === undefined || rawHistory === null) {
    return [];
  }

  if (!Array.isArray(rawHistory)) {
    throw new ApiError(
      "Field 'history' must be an array of messages.",
      400,
      "INVALID_HISTORY",
    );
  }

  const sliced = rawHistory.slice(-MAX_HISTORY_MESSAGES);
  const contents = [];

  for (const item of sliced) {
    if (!item || typeof item !== "object") {
      throw new ApiError(
        "Each history entry must be an object with 'role' and 'text'.",
        400,
        "INVALID_HISTORY",
      );
    }

    const role = normalizeRole(item.role);
    if (!role) {
      throw new ApiError(
        "History message 'role' must be one of: user, sara, assistant, model.",
        400,
        "INVALID_HISTORY",
      );
    }

    const rawText = item.text ?? item.content;
    if (typeof rawText !== "string") {
      throw new ApiError(
        "History message text must be a string.",
        400,
        "INVALID_HISTORY",
      );
    }

    const text = rawText.trim();
    if (!text) continue;

    if (text.length > MAX_MESSAGE_LENGTH) {
      throw new ApiError(
        `History message exceeds maximum length of ${MAX_MESSAGE_LENGTH} characters.`,
        400,
        "MESSAGE_TOO_LONG",
      );
    }

    const previous = contents[contents.length - 1];
    if (previous && previous.role === role) {
      previous.parts[0].text += `\n\n${text}`;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }

  while (contents.length > 0 && contents[0].role !== "user") {
    contents.shift();
  }

  return contents;
}

function normalizeTools(rawTools) {
  if (rawTools === undefined || rawTools === null) {
    return [];
  }

  if (!Array.isArray(rawTools)) {
    throw new ApiError(
      "Field 'tools' must be an array of tool IDs.",
      400,
      "INVALID_TOOLS",
    );
  }

  const unique = [];
  for (const tool of rawTools) {
    if (typeof tool !== "string") {
      throw new ApiError(
        "Each tool ID must be a string.",
        400,
        "INVALID_TOOLS",
      );
    }
    const id = tool.trim().toLowerCase();
    if (!ALLOWED_TOOLS.has(id)) {
      throw new ApiError(
        `Unsupported tool '${id}'. Allowed tools: think, search, image.`,
        400,
        "INVALID_TOOLS",
      );
    }
    if (!unique.includes(id)) {
      unique.push(id);
    }
  }

  return unique;
}

function extractSafeSources(candidate) {
  const chunks = candidate?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];

  const seen = new Set();
  const sources = [];

  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    if (typeof uri !== "string" || seen.has(uri)) continue;

    try {
      const parsed = new URL(uri);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        continue;
      }
      seen.add(uri);
      sources.push({
        title:
          typeof chunk?.web?.title === "string" && chunk.web.title.trim()
            ? chunk.web.title.trim()
            : parsed.hostname,
        url: parsed.toString(),
      });
    } catch {
      // Ignore malformed URLs from provider metadata.
    }
  }

  return sources;
}

function extractTextAndThought(response) {
  const candidate = response?.candidates?.[0];
  const parts = candidate?.content?.parts;

  let reply = "";
  let thought = "";

  if (Array.isArray(parts)) {
    for (const part of parts) {
      if (typeof part?.text !== "string") continue;
      if (part.thought === true) {
        thought += part.text;
      } else {
        reply += part.text;
      }
    }
  }

  if (!reply && typeof response?.text === "string") {
    reply = response.text;
  }

  return {
    reply: reply.trim(),
    thought: thought.trim(),
    sources: extractSafeSources(candidate),
  };
}

function mapProviderError(error) {
  if (error instanceof ApiError) {
    return error;
  }

  const status = error?.status ?? error?.statusCode;
  const message = String(error?.message || "").toLowerCase();

  if (status === 429 || message.includes("quota") || message.includes("rate")) {
    return new ApiError(
      "AI provider rate limit or quota reached. Please try again shortly.",
      429,
      "PROVIDER_RATE_LIMITED",
    );
  }

  if (
    status === 401 ||
    status === 403 ||
    message.includes("api key") ||
    message.includes("permission denied")
  ) {
    return new ApiError(
      "AI provider authentication failed. Check GEMINI_API_KEY on the server.",
      502,
      "PROVIDER_AUTH_ERROR",
    );
  }

  if (status === 400 || message.includes("model not found")) {
    return new ApiError(
      "AI provider rejected the request or model configuration.",
      502,
      "PROVIDER_BAD_REQUEST",
    );
  }

  return new ApiError(
    "Unable to generate a response right now. Please try again.",
    502,
    "PROVIDER_ERROR",
  );
}

async function runGeminiProvider({
  modelId,
  contents,
  useThinking,
  useSearch,
  hasImageTool,
  regenerate,
}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ApiError(
      "GEMINI_API_KEY is not configured on the server.",
      503,
      "MISSING_API_KEY",
    );
  }

  const ai = new GoogleGenAI({ apiKey });

  const systemInstruction = hasImageTool
    ? `${SARA_SYSTEM_INSTRUCTION}\n\nNote: Direct image generation is not enabled on this endpoint yet. If the user asks to create an image, be upfront that you can only describe or prompt it in text for now.`
    : SARA_SYSTEM_INSTRUCTION;

  const config = {
    systemInstruction,
    temperature: regenerate ? 0.95 : 0.75,
  };

  if (useThinking) {
    config.thinkingConfig = { includeThoughts: true };
  }

  if (useSearch) {
    config.tools = [{ googleSearch: {} }];
  }

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents,
      config,
    });

    const parsed = extractTextAndThought(response);
    if (!parsed.reply) {
      throw new ApiError(
        "The AI model returned an empty response. Please try rephrasing.",
        502,
        "EMPTY_RESPONSE",
      );
    }

    return parsed;
  } catch (error) {
    throw mapProviderError(error);
  }
}

// Add future provider implementations here (e.g. openai, anthropic).
const providers = {
  gemini: runGeminiProvider,
};

export async function generateReply({
  message,
  history,
  model,
  tools,
  provider,
  regenerate = false,
}) {
  if (typeof message !== "string" || !message.trim()) {
    throw new ApiError(
      "Field 'message' is required and must be a non-empty string.",
      400,
      "INVALID_MESSAGE",
    );
  }

  const trimmedMessage = message.trim();
  if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
    throw new ApiError(
      `Field 'message' exceeds maximum length of ${MAX_MESSAGE_LENGTH} characters.`,
      400,
      "MESSAGE_TOO_LONG",
    );
  }

  if (regenerate !== undefined && typeof regenerate !== "boolean") {
    throw new ApiError(
      "Field 'regenerate' must be a boolean.",
      400,
      "INVALID_INPUT",
    );
  }

  const providerId = resolveProvider(provider);
  const selectedModel = resolveModel(model);
  const normalizedTools = normalizeTools(tools);
  const contents = normalizeHistory(history);

  const lastMessage = contents[contents.length - 1];
  if (lastMessage && lastMessage.role === "user") {
    lastMessage.parts[0].text += `\n\n${trimmedMessage}`;
  } else {
    contents.push({ role: "user", parts: [{ text: trimmedMessage }] });
  }

  const useThinking =
    selectedModel.supportsThinking || normalizedTools.includes("think");
  const useSearch = normalizedTools.includes("search");
  const hasImageTool = normalizedTools.includes("image");

  const runProvider = providers[providerId];
  const result = await runProvider({
    modelId: selectedModel.modelId,
    contents,
    useThinking,
    useSearch,
    hasImageTool,
    regenerate,
  });

  const data = {
    reply: result.reply,
    model: selectedModel.id,
    modelId: selectedModel.modelId,
    provider: providerId,
  };

  if (result.thought) {
    data.thought = result.thought;
  }

  if (result.sources.length > 0) {
    data.sources = result.sources;
  }

  if (hasImageTool) {
    data.warnings = [
      "Image generation is not supported on POST /api/chat yet. See README for the planned POST /api/images endpoint.",
    ];
  }

  return data;
}
