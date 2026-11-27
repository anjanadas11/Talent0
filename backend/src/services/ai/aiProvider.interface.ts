import { z } from 'zod';

export interface AICompletionOptions {
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: 'json' | 'text';
  timeoutMs?: number;
  maxRetries?: number;
}

export interface EmbeddingResult {
  embedding: number[];
  dimensions: number;
  isMock: boolean;
}

export interface AIStructuredResult<T> {
  data: T;
  rawText: string;
  isMock: boolean;
  provider: string;
  tokensUsed?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface AIProvider {
  readonly name: string;
  readonly isMock: boolean;

  generateText(prompt: string, options?: AICompletionOptions): Promise<{ text: string; isMock: boolean }>;

  generateStructured<T>(
    prompt: string,
    schema: z.ZodSchema<T>,
    options?: AICompletionOptions
  ): Promise<AIStructuredResult<T>>;

  generateEmbedding(text: string): Promise<EmbeddingResult>;
}
