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

  constructor(apiKey: string, model = 'gemini-1.5-flash') {
    this.apiKey = apiKey;
    this.model = model;
  }

  async generateText(prompt: string, options: AICompletionOptions = {}): Promise<{ text: string; isMock: boolean }> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`;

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
      throw new Error(`Gemini API error (${res.status}): ${err}`);
    }

    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

    return { text, isMock: false };
  }

  async generateStructured<T>(
    prompt: string,
    schema: z.ZodSchema<T>,
    options: AICompletionOptions = {}
  ): Promise<AIStructuredResult<T>> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`;

    const systemPrompt = `${options.systemPrompt || 'You are an expert technical interviewer and talent intelligence engine.'}\nRespond with pure JSON only matching schema.`;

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
          maxOutputTokens: options.maxTokens ?? 2500,
        },
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Gemini Structured API error (${res.status}): ${err}`);
    }

    const data = await res.json();
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);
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
  }

  async generateEmbedding(text: string): Promise<EmbeddingResult> {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${this.apiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/text-embedding-004',
          content: { parts: [{ text: text.slice(0, 2048) }] },
        }),
      });

      if (res.ok) {
        const json = await res.json();
        const embedding = json.embedding?.values || [];
        return { embedding, dimensions: embedding.length, isMock: false };
      }
    } catch {
      // Fallback
    }

    const embedding = computeDeterministicEmbedding(text);
    return { embedding, dimensions: embedding.length, isMock: true };
  }
}
