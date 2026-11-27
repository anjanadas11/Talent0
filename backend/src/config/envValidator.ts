/**
 * TALENTO - Production Environment Configuration Validator
 * Validates enterprise security invariants, entropy of secrets, and provider keys.
 */

export interface EnvValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateEnv(options: { isStrictProduction?: boolean } = {}): EnvValidationResult {
  const isProduction = options.isStrictProduction ?? (process.env.NODE_ENV === 'production');
  const errors: string[] = [];
  const warnings: string[] = [];

  const jwtSecret = process.env.JWT_SECRET || '';
  const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || '';
  const databaseUrl = process.env.DATABASE_URL || '';
  const port = process.env.PORT || '5000';
  const aiProvider = (process.env.AI_PROVIDER || 'openai').toLowerCase();
  const openaiKey = process.env.OPENAI_API_KEY || '';
  const geminiKey = process.env.GEMINI_API_KEY || '';

  // 1. Port Validation
  const portNum = parseInt(port, 10);
  if (isNaN(portNum) || portNum < 1 || portNum > 65535) {
    errors.push(`Invalid PORT configuration: "${port}". Must be an integer between 1 and 65535.`);
  }

  // 2. Database Connection URL Validation
  if (!databaseUrl) {
    errors.push('DATABASE_URL is missing. A valid PostgreSQL connection string is required.');
  } else if (!databaseUrl.startsWith('postgresql://') && !databaseUrl.startsWith('postgres://')) {
    errors.push('DATABASE_URL must be a valid postgresql:// connection URI.');
  }

  // 3. JWT Secret Entropy & Security Invariants
  if (!jwtSecret) {
    errors.push('JWT_SECRET is missing. An enterprise HMAC secret is required.');
  } else if (jwtSecret.length < 32) {
    errors.push(`JWT_SECRET is insufficiently secure (${jwtSecret.length} chars). Minimum 32 characters required.`);
  }

  if (!jwtRefreshSecret) {
    errors.push('JWT_REFRESH_SECRET is missing.');
  } else if (jwtRefreshSecret.length < 32) {
    errors.push(`JWT_REFRESH_SECRET is insufficiently secure (${jwtRefreshSecret.length} chars). Minimum 32 characters required.`);
  }

  if (jwtSecret && jwtRefreshSecret && jwtSecret === jwtRefreshSecret) {
    errors.push('JWT_SECRET and JWT_REFRESH_SECRET must be distinct cryptographic keys.');
  }

  // 4. Strict Production Checks
  if (isProduction) {
    const knownInsecurePatterns = ['dev_', 'super_secret', 'placeholder', 'changeme', 'secret_key'];
    if (knownInsecurePatterns.some((pattern) => jwtSecret.toLowerCase().includes(pattern))) {
      errors.push('JWT_SECRET contains default or insecure development patterns. A secure high-entropy production secret is required.');
    }

    if (knownInsecurePatterns.some((pattern) => jwtRefreshSecret.toLowerCase().includes(pattern))) {
      errors.push('JWT_REFRESH_SECRET contains default or insecure development patterns.');
    }

    // AI Provider in Production
    if (aiProvider === 'mock') {
      errors.push('AI_PROVIDER cannot be "mock" in production. A production LLM provider ("openai" or "gemini") is strictly required.');
    } else if (aiProvider === 'openai') {
      if (!openaiKey || openaiKey.includes('placeholder') || openaiKey.includes('your_')) {
        errors.push('Production environment requires a valid OPENAI_API_KEY when AI_PROVIDER is "openai".');
      }
    } else if (aiProvider === 'gemini') {
      if (!geminiKey || geminiKey.includes('placeholder') || geminiKey.includes('your_')) {
        errors.push('Production environment requires a valid GEMINI_API_KEY when AI_PROVIDER is "gemini".');
      }
    }

    // CORS Origin in Production
    const frontendUrl = (process.env.FRONTEND_URL || '').trim();
    const allowedOrigins = (process.env.ALLOWED_ORIGINS || '').trim();
    if (!frontendUrl && !allowedOrigins) {
      errors.push('Production environment requires a configured CORS origin (FRONTEND_URL or ALLOWED_ORIGINS). Wildcard CORS is strictly forbidden in production.');
    } else if (
      (frontendUrl && (frontendUrl.includes('localhost') || frontendUrl.includes('127.0.0.1'))) ||
      (allowedOrigins && (allowedOrigins.includes('localhost') || allowedOrigins.includes('127.0.0.1')))
    ) {
      errors.push('Production FRONTEND_URL / ALLOWED_ORIGINS cannot point to localhost/127.0.0.1. A fully qualified production origin is required.');
    }
  } else {
    // Non-production warnings
    if (jwtSecret.includes('super_secret') || jwtSecret.length < 32) {
      warnings.push('JWT_SECRET is using a development default. Ensure a cryptographically secure key is set for staging/production.');
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

export function assertValidProductionEnv(): void {
  const result = validateEnv({ isStrictProduction: process.env.NODE_ENV === 'production' });
  if (result.warnings.length > 0) {
    result.warnings.forEach((w) => console.warn(`⚠️ [EnvValidator] WARNING: ${w}`));
  }
  if (!result.isValid) {
    const errorMessage = `[EnvValidator] FATAL CONFIGURATION ERROR:\n- ${result.errors.join('\n- ')}`;
    console.error(errorMessage);
    if (process.env.NODE_ENV === 'production') {
      throw new Error(errorMessage);
    }
  }
}
