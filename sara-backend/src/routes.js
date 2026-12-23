import { Router } from "express";
import {
  ApiError,
  generateReply,
  getAvailableModels,
  getProviders,
} from "./ai.js";

export function createApiRouter({ chatRateLimiter } = {}) {
  const router = Router();

  router.get("/health", (_req, res) => {
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    res.json({
      success: true,
      data: {
        status: "ok",
        service: "sara-backend",
        provider: "gemini",
        configured: geminiConfigured,
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      },
    });
  });

  router.get("/models", (_req, res) => {
    const models = getAvailableModels();
    res.json({
      success: true,
      data: {
        defaultModel: models[0].id,
        models,
        providers: getProviders(),
      },
    });
  });

  const chatHandlers = [];
  if (chatRateLimiter) {
    chatHandlers.push(chatRateLimiter);
  }

  chatHandlers.push(async (req, res, next) => {
    try {
      const body = req.body;
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new ApiError(
          "Request body must be a JSON object.",
          400,
          "INVALID_BODY",
        );
      }

      const data = await generateReply({
        message: body.message,
        history: body.history,
        model: body.model,
        tools: body.tools,
        provider: body.provider,
        regenerate: body.regenerate,
      });

      res.json({
        success: true,
        data,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/chat", ...chatHandlers);

  return router;
}
