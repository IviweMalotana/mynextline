export const env = {
  APP_URL: process.env.APP_URL ?? "http://localhost:3001",
  AUTH_SECRET: process.env.AUTH_SECRET ?? "dev-insecure-secret-change-me",

  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY ?? "",
  ANTHROPIC_MODEL: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-5",

  DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY ?? "",
  DEEPSEEK_MODEL: process.env.DEEPSEEK_MODEL ?? "deepseek-flash",
  DEEPSEEK_BASE_URL: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com",
};

export const features = {
  anthropic: Boolean(env.ANTHROPIC_API_KEY),
  deepseek: Boolean(env.DEEPSEEK_API_KEY),
  ai: Boolean(env.ANTHROPIC_API_KEY || env.DEEPSEEK_API_KEY),
};
