// AI runs on the backend. The frontend must not hold provider API keys.
// Availability is reported by GET /api/ai-status.

const PROVIDERS = {
  openai: { name: "OpenAI", defaultModel: "gpt-3.5-turbo" },
  openrouter: { name: "OpenRouter", defaultModel: "x-ai/grok-4-fast:free" },
  anthropic: { name: "Anthropic", defaultModel: "claude-3-haiku-20240307" },
  groq: { name: "Groq", defaultModel: "mixtral-8x7b-32768" },
  ollama: { name: "Ollama", defaultModel: "llama2" },
};

export const getActiveAIProvider = () => {
  const provider = import.meta.env.VITE_AI_PROVIDER || "openrouter";
  const config = PROVIDERS[provider] || PROVIDERS.openrouter;
  return {
    provider,
    name: config.name,
    model: import.meta.env.VITE_AI_MODEL || config.defaultModel,
  };
};

/** @deprecated Use GET /api/ai-status. Kept so existing callers compile. */
export const isAIAvailable = () => true;

export const getAIStatus = () => ({
  available: true,
  message: "AI availability is determined by the backend",
  provider: getActiveAIProvider().provider,
});

export default { getActiveAIProvider, isAIAvailable, getAIStatus };
