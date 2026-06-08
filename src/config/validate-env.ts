const parseFrontendUrls = (frontendUrl: string) =>
  frontendUrl
    .replace(/^\[/, "")
    .replace(/\]$/, "")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean);

const assertRequired = (
  config: Record<string, unknown>,
  key: string,
  errors: string[],
) => {
  if (!config[key] || String(config[key]).trim().length === 0) {
    errors.push(`${key} is required`);
  }
};

const assertUrl = (value: string, key: string, errors: string[]) => {
  try {
    new URL(value);
  } catch {
    errors.push(`${key} must be a valid URL`);
  }
};

export const validateEnv = (config: Record<string, unknown>) => {
  const errors: string[] = [];

  assertRequired(config, "DATABASE_URL", errors);
  assertRequired(config, "JWT_SECRET", errors);
  assertRequired(config, "FRONTEND_URL", errors);

  if (config.DATABASE_URL) {
    assertUrl(String(config.DATABASE_URL), "DATABASE_URL", errors);
  }

  if (config.FRONTEND_URL) {
    const frontendUrls = parseFrontendUrls(String(config.FRONTEND_URL));

    if (!frontendUrls.length) {
      errors.push("FRONTEND_URL must include at least one URL");
    }

    for (const frontendUrl of frontendUrls) {
      assertUrl(frontendUrl, "FRONTEND_URL", errors);
    }
  }

  if (config.PORT && Number.isNaN(Number(config.PORT))) {
    errors.push("PORT must be a number");
  }

  if (
    config.JWT_EXPIRES_IN &&
    String(config.JWT_EXPIRES_IN).trim().length === 0
  ) {
    errors.push("JWT_EXPIRES_IN cannot be empty when provided");
  }

  if (errors.length) {
    throw new Error(`Environment validation failed: ${errors.join(", ")}`);
  }

  return {
    ...config,
    JWT_EXPIRES_IN: config.JWT_EXPIRES_IN || "7d",
    PORT: config.PORT || 3000,
  };
};
