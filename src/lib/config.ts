import { readFile, writeFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import { join } from "path";
import { homedir } from "os";

export interface JjStackConfig {
  autoFetch: boolean;
  slackIntro: string;
  slackClosing: string;
}

const DEFAULT_CONFIG: JjStackConfig = {
  autoFetch: true,
  slackIntro: ":wave: LFR on a stack of PRs:",
  slackClosing: "TIA!",
};

function getConfigDir(): string {
  return join(homedir(), ".jj-stack");
}

function getConfigPath(): string {
  return join(getConfigDir(), "config.json");
}

/**
 * Read the config file. Returns default config if file doesn't exist.
 */
export async function readConfig(): Promise<JjStackConfig> {
  const configPath = getConfigPath();

  if (!existsSync(configPath)) {
    return { ...DEFAULT_CONFIG };
  }

  try {
    const content = await readFile(configPath, "utf-8");
    const parsed = JSON.parse(content);

    // Merge with defaults to handle missing fields
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
    };
  } catch (error) {
    console.warn(
      `Failed to read config from ${configPath}, using defaults:`,
      error,
    );
    return { ...DEFAULT_CONFIG };
  }
}

/**
 * Write the config file, creating the directory if needed.
 */
export async function writeConfig(config: JjStackConfig): Promise<void> {
  const configDir = getConfigDir();
  const configPath = getConfigPath();

  // Ensure config directory exists
  if (!existsSync(configDir)) {
    await mkdir(configDir, { recursive: true });
  }

  await writeFile(configPath, JSON.stringify(config, null, 2), "utf-8");
}

/**
 * Update a single config value
 */
export async function updateConfigValue<K extends keyof JjStackConfig>(
  key: K,
  value: JjStackConfig[K],
): Promise<void> {
  const config = await readConfig();
  config[key] = value;
  await writeConfig(config);
}
