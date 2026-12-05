import { GoogleGenAI } from '@google/genai';

const SERVER_GEMINI_MODEL = 'gemini-4-hydrogen';
const MAX_BODY_BYTES = 6 * 1024 * 1024;

interface GeminiProxyBody {
  contents?: unknown;
  config?: Record<string, unknown>;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function getServerApiKey(): string {
  return (process.env.GEMINI_API_KEY ?? '').trim();
}

export async function handleGeminiRequest(request: Request): Promise<Response> {
  if (request.method === 'GET') {
    return jsonResponse({
      ok: true,
      serverKeyConfigured: Boolean(getServerApiKey()),
      model: SERVER_GEMINI_MODEL,
    });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed. Use POST.' }, 405);
  }

  const apiKey = getServerApiKey();
  if (!apiKey) {
    return jsonResponse({ error: 'SERVER_KEY_NOT_CONFIGURED' }, 503);
  }

  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'Payload exceeds 6 MB limit.' }, 413);
  }

  let parsed: GeminiProxyBody;
  try {
    parsed = (await request.json()) as GeminiProxyBody;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const validContents =
    (typeof parsed.contents === 'string' && parsed.contents.trim().length > 0) ||
    (Array.isArray(parsed.contents) && parsed.contents.length > 0);

  if (!validContents) {
    return jsonResponse({ error: 'Request body must include non-empty "contents".' }, 400);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: SERVER_GEMINI_MODEL,
      contents: parsed.contents as Parameters<typeof ai.models.generateContent>[0]['contents'],
      config: parsed.config as Parameters<typeof ai.models.generateContent>[0]['config'],
    });
    return jsonResponse({ text: response.text ?? '' }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini upstream request failed.';
    return jsonResponse({ error: message.slice(0, 200) }, 502);
  }
}

export async function GET(request: Request): Promise<Response> {
  return handleGeminiRequest(request);
}

export async function POST(request: Request): Promise<Response> {
  return handleGeminiRequest(request);
}
