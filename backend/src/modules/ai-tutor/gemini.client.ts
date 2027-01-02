import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export interface GeminiPart {
  text?: string;
  /** The model's own notes, not meant for the reader. */
  thought?: boolean;
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> };
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> };
  // Anything else, such as thoughtSignature, must go back exactly as it came.
  [other: string]: unknown;
}

export interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

export interface GeminiFunction {
  name: string;
  description: string;
  parameters?: Record<string, unknown>;
}

export interface GeminiReply {
  content: GeminiContent;
  tokensIn: number;
  tokensOut: number;
}

/** Google's Gemini API. Called directly because the old SDK drops fields newer models need back. */
@Injectable()
export class GeminiClient {
  readonly chatModel: string;
  readonly embeddingModel: string;
  private readonly apiKey: string | null;
  private readonly baseUrl: string;

  constructor(config: ConfigService) {
    const key = (config.get<string>("GOOGLE_API_KEY") || config.get<string>("GEMINI_API_KEY") || "").trim();
    this.apiKey = key && !key.startsWith("your-") ? key : null;
    this.chatModel = config.get<string>("GEMINI_MODEL") || "gemini-3.5-flash-lite";
    this.embeddingModel = config.get<string>("GEMINI_EMBEDDING_MODEL") || "gemini-embedding-2";
    this.baseUrl = (
      config.get<string>("GEMINI_BASE_URL") || "https://generativelanguage.googleapis.com"
    ).replace(/\/$/, "");
  }

  get isConfigured() {
    return this.apiKey !== null;
  }

  async generate(
    request: { system: string; contents: GeminiContent[]; functions: GeminiFunction[]; mayCall: boolean },
    timeoutMs: number
  ): Promise<GeminiReply> {
    const body = await this.post(
      `${this.chatModel}:generateContent`,
      {
        systemInstruction: { parts: [{ text: request.system }] },
        contents: request.contents,
        tools: [{ functionDeclarations: request.functions }],
        toolConfig: { functionCallingConfig: { mode: request.mayCall ? "AUTO" : "NONE" } },
        generationConfig: { maxOutputTokens: 4096 },
      },
      timeoutMs
    );
    const candidate = body.candidates?.[0];
    const parts: GeminiContent["parts"] = candidate?.content?.parts ?? [];
    // It sometimes finishes without writing anything; the caller may ask again.
    if (!parts.length && !["STOP", "MALFORMED_FUNCTION_CALL"].includes(candidate?.finishReason)) {
      throw new Error(`no answer (${body.promptFeedback?.blockReason ?? candidate?.finishReason ?? "empty"})`);
    }
    return {
      content: { ...candidate.content, parts, role: "model" },
      tokensIn: body.usageMetadata?.promptTokenCount ?? 0,
      tokensOut:
        (body.usageMetadata?.candidatesTokenCount ?? 0) + (body.usageMetadata?.thoughtsTokenCount ?? 0),
    };
  }

  /** The meaning of each text as a vector of length 1, so that a dot product compares two. */
  async embed(texts: string[], purpose: "document" | "query", timeoutMs = 30_000): Promise<Float32Array[]> {
    const model = `models/${this.embeddingModel}`;
    const body = await this.post(
      `${this.embeddingModel}:batchEmbedContents`,
      {
        requests: texts.map((text) => ({
          model,
          content: {
            parts: [
              { text: purpose === "query" ? `task: search result | query: ${text}` : `title: none | text: ${text}` },
            ],
          },
          outputDimensionality: 768,
        })),
      },
      timeoutMs
    );
    const vectors: number[][] = (body.embeddings ?? []).map((e: { values: number[] }) => e.values);
    if (vectors.length !== texts.length) throw new Error("the number of embeddings does not match");
    return vectors.map((values) => {
      const length = Math.hypot(...values) || 1;
      return Float32Array.from(values, (v) => v / length);
    });
  }

  private async post(path: string, payload: unknown, timeoutMs: number): Promise<any> {
    if (!this.apiKey) throw new Error("GOOGLE_API_KEY is not set");
    const endsAt = Date.now() + timeoutMs;
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(`${this.baseUrl}/v1beta/models/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(Math.max(endsAt - Date.now(), 1)),
      });
      if (response.ok) return response.json();
      const detail = (await response.text()).slice(0, 300);
      // Busy, or a short hiccup: worth one more try if there is time.
      if (attempt > 1 || ![429, 500, 503].includes(response.status) || endsAt - Date.now() < 5_000) {
        throw new Error(`Gemini answered ${response.status}: ${detail}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 1_500));
    }
  }
}
