import { z } from 'zod';
import {
  AIProvider,
  AICompletionOptions,
  AIStructuredResult,
  EmbeddingResult,
} from './aiProvider.interface';

export class OpenAIProvider implements AIProvider {
  readonly name = 'openai';
  readonly isMock = false;

  private apiKey: string;
  private model: string;
  private embeddingModel: string;

  constructor(apiKey: string, model = 'gpt-4o-mini', embeddingModel = 'text-embedding-3-small') {
    this.apiKey = apiKey;
    this.model = model;
    this.embeddingModel = embeddingModel;
  }

  private async fetchWithRetry(url: string, options: RequestInit, maxRetries = 3, timeoutMs = 25000): Promise<Response> {
    let attempt = 0;
    while (attempt < maxRetries) {
      attempt++;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(url, {
          ...options,
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (response.status === 429) {
          // Rate limited
          const retryAfter = response.headers.get('Retry-After');
          const delay = retryAfter ? parseInt(retryAfter, 10) * 1000 : Math.pow(2, attempt) * 1000 + Math.random() * 500;
          console.warn(`[OpenAIProvider] Rate limited (429). Retrying in ${delay}ms (attempt ${attempt}/${maxRetries})...`);
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }

        if (response.status >= 500 && attempt < maxRetries) {
          const delay = Math.pow(2, attempt) * 1000;
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }

        return response;
      } catch (err: any) {
        clearTimeout(timer);
        if (attempt >= maxRetries) {
          throw new Error(`[OpenAIProvider] Request failed after ${maxRetries} attempts: ${err?.message || err}`);
        }
        await new Promise((r) => setTimeout(r, Math.pow(2, attempt) * 500));
      }
    }

    throw new Error(`[OpenAIProvider] Request failed after ${maxRetries} retries.`);
  }

  async generateText(prompt: string, options: AICompletionOptions = {}): Promise<{ text: string; isMock: boolean }> {
    const res = await this.fetchWithRetry(
      'https://api.openai.com/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages: [
            ...(options.systemPrompt ? [{ role: 'system', content: options.systemPrompt }] : []),
            { role: 'user', content: prompt },
          ],
          temperature: options.temperature ?? 0.7,
          max_tokens: options.maxTokens ?? 1500,
        }),
      },
      options.maxRetries ?? 3,
      options.timeoutMs ?? 30000
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI Chat API error (${res.status}): ${errText}`);
    }

    const json = await res.json();
    const content = json.choices?.[0]?.message?.content || '';

    return {
      text: content,
      isMock: false,
    };
  }

  async generateStructured<T>(
    prompt: string,
    schema: z.ZodSchema<T>,
    options: AICompletionOptions = {}
  ): Promise<AIStructuredResult<T>> {
    const systemPrompt = `${options.systemPrompt || 'You are an expert technical interviewer and talent intelligence engine.'}\nYou must reply strictly with a valid JSON object matching the requested schema. Do not include markdown code block syntax (like \`\`\`json) or conversational preamble.`;

    const res = await this.fetchWithRetry(
      'https://api.openai.com/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
          temperature: options.temperature ?? 0.4,
          max_tokens: options.maxTokens ?? 2500,
        }),
      },
      options.maxRetries ?? 3,
      options.timeoutMs ?? 35000
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI Structured Completion error (${res.status}): ${errText}`);
    }

    const json = await res.json();
    const rawContent = json.choices?.[0]?.message?.content || '{}';

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawContent);
    } catch (e: any) {
      throw new Error(`Failed to parse OpenAI JSON output: ${e?.message}`);
    }

    const validated = schema.parse(parsedJson);

    return {
      data: validated,
      rawText: rawContent,
      isMock: false,
      provider: this.name,
      tokensUsed: {
        promptTokens: json.usage?.prompt_tokens || 0,
        completionTokens: json.usage?.completion_tokens || 0,
        totalTokens: json.usage?.total_tokens || 0,
      },
    };
  }

  async generateEmbedding(text: string): Promise<EmbeddingResult> {
    const res = await this.fetchWithRetry('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.embeddingModel,
        input: text.slice(0, 8000),
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI Embeddings error (${res.status}): ${errText}`);
    }

    const json = await res.json();
    const embedding = json.data?.[0]?.embedding || [];

    return {
      embedding,
      dimensions: embedding.length,
      isMock: false,
    };
  }
}
