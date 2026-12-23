# Sara AI Backend

Minimal standalone Node.js + Express backend for **Sara AI**, powered by the official Google Gemini SDK (`@google/genai`).

## Structure

```text
sara-backend/
├── src/
│   ├── server.js   # Express app, CORS, rate limiting, error handling
│   ├── ai.js       # Provider registry (Gemini now, extensible for OpenAI/Claude)
│   └── routes.js   # /api/health, /api/models, /api/chat
├── package.json
├── .env.example
├── .gitignore
└── README.md
```

## 1. Install Dependencies

Requires Node.js 18+.

```bash
cd sara-backend
npm install
```

## 2. Configure Environment Variables

Copy `.env.example` to `.env` and add your Gemini API key:

```bash
cp .env.example .env
```

```env
PORT=3000
GEMINI_API_KEY=your_gemini_api_key_here
DEFAULT_MODEL=gemini-2.5-flash
```

Optional settings in `.env`:

- `THINKING_MODEL` — Gemini model used for **Sara Thinking** (defaults to `gemini-2.5-pro`).
- `ALLOWED_MODELS` — Comma-separated extra Gemini model IDs allowed in `POST /api/chat`.
- `ALLOWED_ORIGINS` — Comma-separated frontend origins allowed by CORS (defaults to `http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000`).
- `RATE_LIMIT_WINDOW_MS` — Rate limit window in ms (default `60000`).
- `RATE_LIMIT_MAX` — Max `POST /api/chat` requests per IP per window (default `30`).
- `TRUST_PROXY` — Set to `1` when deployed behind a single reverse proxy.

## 3. Start the Server

```bash
npm start
```

Or with auto-reload during development:

```bash
npm run dev
```

Server starts at `http://localhost:3000`.

## 4. API Endpoints

All responses use a consistent JSON format:

- Success: `{ "success": true, "data": { ... } }`
- Error: `{ "success": false, "error": { "code": "...", "message": "..." } }`

### `GET /api/health`

Checks server status and whether `GEMINI_API_KEY` is configured.

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "sara-backend",
    "provider": "gemini",
    "configured": true,
    "uptimeSeconds": 12,
    "timestamp": "2026-12-22T23:40:00.000Z"
  }
}
```

### `GET /api/models`

Returns available Sara AI model presets (`fast`, `thinking`) and provider status (`gemini`, `openai`, `anthropic`).

### `POST /api/chat`

Sends a user message with optional conversation history, model choice, and frontend tool toggles to Gemini.

Request body:

```json
{
  "message": "Explain how rainbows form, simply",
  "history": [
    { "role": "user", "text": "Hi" },
    { "role": "sara", "text": "Hey. Good to see you." }
  ],
  "model": "fast",
  "tools": ["search"],
  "regenerate": false
}
```

- `message` *(required)*: Non-empty string (max 16,000 characters).
- `history` *(optional)*: Array of up to 40 previous messages. Supports `role` values `user`, `sara`, `assistant`, or `model`, and reads `text` or `content`.
- `model` *(optional)*: `"fast"` (default), `"thinking"`, or a configured Gemini model ID from `GET /api/models`.
- `tools` *(optional)*: Array containing any of:
  - `"think"` — Enables thinking mode and returns `data.thought`.
  - `"search"` — Enables Google Search grounding and returns `data.sources` when available.
  - `"image"` — Accepted without faking an image; returns a warning in `data.warnings` and answers in text.
- `provider` *(optional)*: Defaults to `"gemini"` (`openai` and `anthropic` return `501` until implemented).
- `regenerate` *(optional)*: Boolean; slightly increases sampling temperature for a fresher retry.

Response:

```json
{
  "success": true,
  "data": {
    "reply": "Sunlight looks white, but it's really every colour mixed together...",
    "thought": "Returned when model is 'thinking' or 'think' tool is enabled",
    "sources": [
      { "title": "Source title", "url": "https://example.com" }
    ],
    "model": "fast",
    "modelId": "gemini-2.5-flash",
    "provider": "gemini"
  }
}
```

## 5. Testing with Postman

1. **Health check**:
   - Method: `GET`
   - URL: `http://localhost:3000/api/health`
   - Send — verify `200 OK` and `"configured": true` after setting `.env`.
2. **List models**:
   - Method: `GET`
   - URL: `http://localhost:3000/api/models`
   - Send — verify `fast` and `thinking` models appear.
3. **Send a chat message**:
   - Method: `POST`
   - URL: `http://localhost:3000/api/chat`
   - Headers: `Content-Type: application/json`
   - Body → **raw** → **JSON**:
     ```json
     {
       "message": "Show me a tiny JavaScript function that reverses a string",
       "model": "fast",
       "history": []
     }
     ```
   - Send — verify `"success": true` and a live Gemini reply in `data.reply`.
4. **Test thinking mode**:
   - Send the same request with `"model": "thinking"` (or `"tools": ["think"]`) and verify `data.thought` is returned when the model provides thought summaries.

## 6. Frontend Compatibility & Future Endpoints

This backend matches Sara AI's current frontend (`App.tsx`) message structure (`role: "user" | "sara"`, `text`, `thought`), model selector (`"fast" | "thinking"`), `RichText` formatting (`**bold**`, `` `code` ``, `• ` bullets), and regenerate action.

The following frontend features are **not yet backed by an endpoint** in this minimal version and should be added later if needed:

- **`POST /api/images`** — Required for the **Create image** tool toggle to return real generated images.
- **`POST /api/transcribe`** — Required for the **Voice input** (microphone) button to convert audio to text (or use browser Web Speech API on the frontend).
- **`POST /api/chat/stream`** — Optional SSE streaming endpoint to replace the frontend's local word-by-word typing animation with real token streaming.
- **`GET / POST / DELETE /api/sessions`** — Optional persistence endpoints if chat history and search should sync across reloads or devices (currently stored in frontend state only).
- **`POST /api/messages/:id/feedback`** — Optional endpoint to persist the **Like** button state.

## 7. Adding OpenAI or Claude Later

Install the provider's official SDK, add an async handler function in `src/ai.js`, register it inside the `providers` object, and enable it in `getProviders()` and `resolveProvider()`. Keep all API keys in `.env` on the server.
