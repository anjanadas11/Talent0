import { z } from 'zod';
import {
  AIProvider,
  AICompletionOptions,
  AIStructuredResult,
  EmbeddingResult,
} from './aiProvider.interface';
import { computeDeterministicEmbedding } from './mockProvider';

export class GeminiProvider implements AIProvider {
  readonly name = 'gemini';
  readonly isMock = false;

  private apiKey: string;
  private model: string;

  constructor(apiKey: string, model = 'gemini-3.5-flash-lite') {
    this.apiKey = apiKey;
    this.model = model;
  }

  private getCandidateModels(): string[] {
    const list = [this.model, 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest'];
    return Array.from(new Set(list));
  }

  async generateText(prompt: string, options: AICompletionOptions = {}): Promise<{ text: string; isMock: boolean }> {
    const candidateModels = this.getCandidateModels();
    let lastError: Error | null = null;

    for (const model of candidateModels) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              ...(options.systemPrompt ? [{ role: 'user', parts: [{ text: `[System Instruction]: ${options.systemPrompt}` }] }] : []),
              { role: 'user', parts: [{ text: prompt }] },
            ],
            generationConfig: {
              temperature: options.temperature ?? 0.7,
              maxOutputTokens: options.maxTokens ?? 1500,
            },
          }),
        });

        if (!res.ok) {
          const err = await res.text();
          throw new Error(`Gemini API error (${res.status}) on model ${model}: ${err}`);
        }

        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        return { text, isMock: false };
      } catch (err: any) {
        lastError = err;
        console.warn(`[GeminiProvider] Attempt with model ${model} failed, trying next fallback:`, err?.message);
      }
    }

    throw lastError || new Error('Failed to generate text across all Gemini candidate models');
  }

  async generateStructured<T>(
    prompt: string,
    schema: z.ZodSchema<T>,
    options: AICompletionOptions = {}
  ): Promise<AIStructuredResult<T>> {
    const candidateModels = this.getCandidateModels();
    let lastError: Error | null = null;

    const systemPrompt = `${options.systemPrompt || 'You are an expert technical interviewer and talent intelligence engine.'}\nRespond with pure JSON only matching schema.`;

    for (const model of candidateModels) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              { role: 'user', parts: [{ text: `${systemPrompt}\n\nUser Request: ${prompt}` }] },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: options.temperature ?? 0.3,
              maxOutputTokens: options.maxTokens ?? 3500,
            },
          }),
        });

        if (!res.ok) {
          const err = await res.text();
          throw new Error(`Gemini Structured API error (${res.status}) on model ${model}: ${err}`);
        }

        const data = await res.json();
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        let parsed = JSON.parse(rawText);
        if (Array.isArray(parsed)) {
          parsed = { questions: parsed };
        }
        const validated = schema.parse(parsed);

        return {
          data: validated,
          rawText,
          isMock: false,
          provider: this.name,
          tokensUsed: {
            promptTokens: data.usageMetadata?.promptTokenCount || 0,
            completionTokens: data.usageMetadata?.candidatesTokenCount || 0,
            totalTokens: data.usageMetadata?.totalTokenCount || 0,
          },
        };
      } catch (err: any) {
        lastError = err;
        console.warn(`[GeminiProvider] Structured attempt with model ${model} failed, trying next fallback:`, err?.message);
      }
    }

    throw lastError || new Error('Failed to generate structured data across all Gemini candidate models');
  }

  async generateEmbedding(text: string): Promise<EmbeddingResult> {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${this.apiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/gemini-embedding-001',
          content: { parts: [{ text: text.slice(0, 2048) }] },
        }),
      });

      if (res.ok) {
        const json = await res.json();
        const embedding = json.embedding?.values || [];
        return { embedding, dimensions: embedding.length, isMock: false };
      }
    } catch {
      // Fallback to deterministic embedding
    }

    const embedding = computeDeterministicEmbedding(text);
    return { embedding, dimensions: embedding.length, isMock: true };
  }
}
