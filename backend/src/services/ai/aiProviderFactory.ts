import { AIProvider } from './aiProvider.interface';
import { MockAIProvider } from './mockProvider';
import { OpenAIProvider } from './openaiProvider';
import { GeminiProvider } from './geminiProvider';

let cachedProvider: AIProvider | null = null;

export function getAIProvider(): AIProvider {
  if (cachedProvider) {
    return cachedProvider;
  }

  const requestedProvider = (process.env.AI_PROVIDER || 'openai').toLowerCase();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const isProduction = process.env.NODE_ENV === 'production';

  // Check OpenAI
  if (requestedProvider === 'openai') {
    if (openaiKey && !openaiKey.includes('placeholder') && !openaiKey.includes('your_')) {
      console.log('🤖 [AI Provider] Initialized OpenAI Provider (gpt-4o-mini)');
      cachedProvider = new OpenAIProvider(openaiKey);
      return cachedProvider;
    }
    if (isProduction) {
      throw new Error('[AI Provider] FATAL: Production environment cannot fall back to mock AI provider. Valid OPENAI_API_KEY is strictly required.');
    }
    console.warn('⚠️ [AI Provider] OPENAI_API_KEY not configured or is placeholder. Falling back to Mock AI Provider in non-production environment.');
  }

  // Check Gemini (prioritize if requested or if GEMINI_API_KEY is configured)
  if (requestedProvider === 'gemini' || (geminiKey && !openaiKey)) {
    if (geminiKey && !geminiKey.includes('placeholder') && !geminiKey.includes('your_')) {
      console.log('🤖 [AI Provider] Initialized Gemini Provider (gemini-3.5-flash-lite)');
      cachedProvider = new GeminiProvider(geminiKey, 'gemini-3.5-flash-lite');
      return cachedProvider;
    }
    if (isProduction) {
      throw new Error('[AI Provider] FATAL: Production environment cannot fall back to mock AI provider. Valid GEMINI_API_KEY is strictly required.');
    }
    console.warn('⚠️ [AI Provider] GEMINI_API_KEY not configured or is placeholder. Falling back to Mock AI Provider in non-production environment.');
  }

  if (isProduction) {
    throw new Error('[AI Provider] FATAL: Production environment cannot fall back to mock AI provider. Mock AI Provider is strictly forbidden in production (NODE_ENV=production). Configure a real AI provider.');
  }

  console.log('🧪 [AI Provider] Initialized Mock AI Provider (Deterministic & Domain-Aware)');
  cachedProvider = new MockAIProvider();
  return cachedProvider;
}

export function resetAIProviderCache(): void {
  cachedProvider = null;
}
