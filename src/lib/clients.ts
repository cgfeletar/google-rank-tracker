import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import type { ClientConfig, TrackerConfig } from "@/types/tracker";

const CLIENTS_DIR = resolve(process.cwd(), "config/clients");

const DEFAULTS = {
  gl: "us",
  hl: "en",
  device: "desktop",
  maxPages: 10,
} as const;

export function slugifyClientName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function ensureClientsDir() {
  mkdirSync(CLIENTS_DIR, { recursive: true });
}

function isClientFile(name: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(name);
}

function normalizeClient(
  raw: Partial<ClientConfig> & { id: string },
): ClientConfig {
  if (!raw.name || !raw.domain || !raw.location || !Array.isArray(raw.keywords)) {
    throw new Error(`Client ${raw.id} is missing required fields`);
  }
  return {
    id: raw.id,
    name: raw.name,
    domain: raw.domain,
    location: raw.location,
    gl: raw.gl ?? DEFAULTS.gl,
    hl: raw.hl ?? DEFAULTS.hl,
    device: raw.device ?? DEFAULTS.device,
    maxPages: raw.maxPages ?? DEFAULTS.maxPages,
    keywords: raw.keywords.map((k) => String(k).trim()).filter(Boolean),
  };
}

export function listClients(): ClientConfig[] {
  ensureClientsDir();
  return readdirSync(CLIENTS_DIR)
    .filter(isClientFile)
    .map((file) => loadClient(file.replace(/\.json$/, "")))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function loadClient(id: string): ClientConfig {
  ensureClientsDir();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    throw new Error(`Invalid client id: ${id}`);
  }
  const path = resolve(CLIENTS_DIR, `${id}.json`);
  if (!existsSync(path)) {
    throw new Error(`Client not found: ${id}`);
  }
  const raw = JSON.parse(readFileSync(path, "utf8")) as Partial<ClientConfig>;
  return normalizeClient({ ...raw, id });
}

export function clientExists(id: string): boolean {
  return existsSync(resolve(CLIENTS_DIR, `${id}.json`));
}

export type CreateClientInput = {
  name: string;
  domain: string;
  location: string;
  keywords: string[];
  gl?: string;
  hl?: string;
  device?: string;
  maxPages?: number;
  id?: string;
};

export function createClient(input: CreateClientInput): ClientConfig {
  ensureClientsDir();
  const name = input.name.trim();
  const domain = input.domain.trim().replace(/^https?:\/\//i, "").replace(/\/$/, "");
  const location = input.location.trim();
  const keywords = input.keywords.map((k) => k.trim()).filter(Boolean);

  if (!name || !domain || !location || keywords.length === 0) {
    throw new Error("Name, domain, location, and at least one keyword are required");
  }

  const id = (input.id ?? slugifyClientName(name)).trim();
  if (!id) throw new Error("Could not derive a client id from the name");
  if (clientExists(id)) {
    throw new Error(`A client with id "${id}" already exists`);
  }

  const client = normalizeClient({
    id,
    name,
    domain,
    location,
    keywords,
    gl: input.gl,
    hl: input.hl,
    device: input.device,
    maxPages: input.maxPages,
  });

  writeFileSync(
    resolve(CLIENTS_DIR, `${id}.json`),
    JSON.stringify(client, null, 2) + "\n",
  );
  mkdirSync(resolve(process.cwd(), "data/runs", id), { recursive: true });
  return client;
}

/** TrackerConfig slice used by the ranker. */
export function toTrackerConfig(client: ClientConfig): TrackerConfig {
  return {
    domain: client.domain,
    location: client.location,
    gl: client.gl,
    hl: client.hl,
    device: client.device,
    maxPages: client.maxPages,
    keywords: client.keywords,
  };
}
