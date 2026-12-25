import type { AccountKey, AccountRecord, ManagerSnapshot, ProviderInfo } from "./types";

export type PrimeCategory = "all" | "work" | "personal" | "research" | "creator";

export interface PrimeSitePreset {
  id: string;
  name: string;
  shortName: string;
  entryUrl: string;
  allowedHosts: string;
  tagline: string;
  accent: string;
  isBuiltin?: boolean;
}

export const PRIME_AI_PRESETS: PrimeSitePreset[] = [
  {
    id: "muse",
    name: "Muse",
    shortName: "Muse",
    entryUrl: "https://muse.ai/",
    allowedHosts: "",
    tagline: "Multi-agent AI workspace",
    accent: "#2563EB",
    isBuiltin: true,
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    shortName: "GPT",
    entryUrl: "https://chatgpt.com/",
    allowedHosts: "auth.openai.com, openai.com",
    tagline: "OpenAI flagship chat",
    accent: "#10A37F",
  },
  {
    id: "gemini",
    name: "Gemini",
    shortName: "Gemini",
    entryUrl: "https://gemini.google.com/",
    allowedHosts: "accounts.google.com",
    tagline: "Google multimodal AI",
    accent: "#2563EB",
  },
  {
    id: "claude",
    name: "Claude",
    shortName: "Claude",
    entryUrl: "https://claude.ai/",
    allowedHosts: "accounts.google.com",
    tagline: "Anthropic coding & writing",
    accent: "#D97757",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    shortName: "DS",
    entryUrl: "https://chat.deepseek.com/",
    allowedHosts: "",
    tagline: "Deep reasoning assistant",
    accent: "#4D6BFE",
  },
  {
    id: "grok",
    name: "Grok",
    shortName: "Grok",
    entryUrl: "https://grok.com/",
    allowedHosts: "x.ai, accounts.x.ai",
    tagline: "Real-time AI from xAI",
    accent: "#334155",
  },
  {
    id: "manus",
    name: "Manus",
    shortName: "Manus",
    entryUrl: "https://manus.im/",
    allowedHosts: "manus.im, accounts.google.com",
    tagline: "Autonomous AI agent",
    accent: "#0F766E",
  },
  {
    id: "perplexity",
    name: "Perplexity",
    shortName: "Pplx",
    entryUrl: "https://www.perplexity.ai/",
    allowedHosts: "perplexity.ai, accounts.google.com",
    tagline: "AI answer engine",
    accent: "#0891B2",
  },
];

export const PRIME_CATEGORIES: Array<{ id: PrimeCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "work", label: "Work" },
  { id: "personal", label: "Personal" },
  { id: "research", label: "Research" },
  { id: "creator", label: "Creator" },
];

const ACCOUNT_TAGS_STORAGE_KEY = "growit-prime_account_tags_v1";
const BROADCAST_HISTORY_KEY = "growit-prime_broadcast_history_v1";
const PRIVACY_PIN_KEY = "growit-prime_privacy_pin_hash_v1";
const PRIVACY_PIN_ATTEMPTS_KEY = "growit-prime_privacy_pin_attempts_v1";
const PIN_PBKDF2_ITERATIONS = 210000;

export interface BroadcastTargetResult {
  key: string;
  providerId: string;
  uuid: string;
  alias: string;
  providerName: string;
  mode: "native" | "web";
  status: "queued" | "sending" | "sent" | "opened" | "error";
  replyPreview?: string;
  errorText?: string;
  elapsedMs?: number;
}

export interface BroadcastHistoryItem {
  id: string;
  prompt: string;
  createdAtMs: number;
  targetCount: number;
  targetNames: string[];
}

export interface CompareColumnState {
  key: string;
  providerId: string;
  uuid: string;
  alias: string;
  providerName: string;
  mode: "native" | "web";
  status: "idle" | "running" | "done" | "web_ready" | "error";
  responseText: string;
  elapsedMs?: number;
  errorText?: string;
}

export interface PrimeHubCallbacks {
  rerender: () => void;
  showToast: (text: string) => void;
  openAccount: (providerId: string, uuid: string) => Promise<void> | void;
  quickLaunchPreset: (preset: PrimeSitePreset) => Promise<void> | void;
  openAddAccountModal: () => void;
  openCustomSiteModal: () => void;
  openPromptTemplatesModal: () => void;
  openAppearanceModal: () => void;
  openTab: (tab: "home" | "accounts" | "broadcast" | "compare" | "more") => void;
  isNativeAccount: (acc: AccountRecord) => boolean;
  sendNativeDirectPrompt: (providerId: string, uuid: string, prompt: string) => Promise<string>;
  saveNote: (title: string, content: string) => Promise<void> | void;
  onLockStateChange: () => void;
}

// Persistent state
const accountTags = new Map<string, Exclude<PrimeCategory, "all">>();
let activeHomeCategory: PrimeCategory = "all";
let activeAccountsCategory: PrimeCategory = "all";
let quickAddPickerOpen = false;

// Broadcast state
let broadcastPrompt = "";
const broadcastSelectedKeys = new Set<string>();
let broadcastRunning = false;
let broadcastResults: BroadcastTargetResult[] = [];
let broadcastHistory: BroadcastHistoryItem[] = [];

// Compare state
let comparePrompt = "";
const compareSelectedKeys = new Set<string>();
let compareRunning = false;
let compareColumns: CompareColumnState[] = [];
let compareMobileActiveKey = "";

// Privacy Lock state
let privacyPinHash = "";
let privacyLocked = false;
let privacyPinEntry = "";
let privacyPinError = "";
let privacyModalOpen = false;
let privacyModalMode: "setup" | "disable" = "setup";
let privacyDraftPin = "";
let privacyDraftConfirm = "";
let privacyModalError = "";
let privacyPinFailures = 0;
let privacyPinLockedUntilMs = 0;

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function accountTagKey(providerId: string, uuid: string): string {
  return `${providerId}:${uuid}`;
}

export function initPrimeHubState(): void {
  try {
    const rawTags = localStorage.getItem(ACCOUNT_TAGS_STORAGE_KEY);
    if (rawTags) {
      const parsed = JSON.parse(rawTags) as Record<string, string>;
      accountTags.clear();
      for (const [k, v] of Object.entries(parsed)) {
        if (v === "work" || v === "personal" || v === "research" || v === "creator") {
          accountTags.set(k, v);
        }
      }
    }
  } catch {
    // ignore storage errors
  }

  try {
    const rawHistory = localStorage.getItem(BROADCAST_HISTORY_KEY);
    if (rawHistory) {
      const parsed = JSON.parse(rawHistory) as BroadcastHistoryItem[];
      if (Array.isArray(parsed)) {
        broadcastHistory = parsed.slice(0, 12);
      }
    }
  } catch {
    // ignore
  }

  try {
    const storedHash = localStorage.getItem(PRIVACY_PIN_KEY) || "";
    privacyPinHash = storedHash;
    privacyLocked = Boolean(storedHash);
  } catch {
    privacyPinHash = "";
    privacyLocked = false;
  }

  try {
    const rawAttempts = localStorage.getItem(PRIVACY_PIN_ATTEMPTS_KEY);
    if (rawAttempts) {
      const parsed = JSON.parse(rawAttempts) as { failures?: number; lockedUntilMs?: number };
      privacyPinFailures = Math.max(0, Math.floor(parsed.failures ?? 0));
      privacyPinLockedUntilMs = Math.max(0, Math.floor(parsed.lockedUntilMs ?? 0));
    }
  } catch {
    privacyPinFailures = 0;
    privacyPinLockedUntilMs = 0;
  }
}

function saveAccountTags(): void {
  try {
    const obj: Record<string, string> = {};
    accountTags.forEach((v, k) => {
      obj[k] = v;
    });
    localStorage.setItem(ACCOUNT_TAGS_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // ignore
  }
}

function saveBroadcastHistory(): void {
  try {
    localStorage.setItem(BROADCAST_HISTORY_KEY, JSON.stringify(broadcastHistory.slice(0, 12)));
  } catch {
    // ignore
  }
}

// The PIN is a screen lock only. It does not encrypt accounts, cookies or
// any other data. The stored verifier is a salted PBKDF2 hash so a leaked
// localStorage value is not a trivially reversible unsalted hash of a
// 4-digit PIN, and failed attempts back off with a stored lockout.
interface PinRecordV2 {
  v: 2;
  algo: string;
  iterations: number;
  salt: string;
  hash: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

function base64ToBytes(raw: string): Uint8Array {
  const bin = atob(raw);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function derivePinHashBase64(
  pin: string,
  salt: Uint8Array,
  iterations: number
): Promise<string | null> {
  if (typeof crypto === "undefined" || !crypto.subtle) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`growit-prime:pin:v2:${pin}`),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    key,
    256
  );
  return bytesToBase64(new Uint8Array(bits));
}

function fallbackIteratedHash(pin: string, saltB64: string, iterations: number): string {
  // Only used where WebCrypto is unavailable. Still salted and iterated,
  // but much weaker than PBKDF2, so it is labelled as a fallback.
  let h = 2166136261;
  const input = `growit-prime:pin:v2:${saltB64}:${pin}`;
  for (let round = 0; round < iterations; round += 1) {
    for (let i = 0; i < input.length; i += 1) {
      h ^= input.charCodeAt(i) + round;
      h = Math.imul(h, 16777619);
    }
  }
  return `fnv1a_${(h >>> 0).toString(16)}`;
}

async function createPinRecord(pin: string): Promise<string> {
  const salt = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(salt);
  } else {
    for (let i = 0; i < salt.length; i += 1) salt[i] = Math.floor(Math.random() * 256);
  }
  const saltB64 = bytesToBase64(salt);
  const derived = await derivePinHashBase64(pin, salt, PIN_PBKDF2_ITERATIONS);
  const record: PinRecordV2 = derived
    ? {
        v: 2,
        algo: "PBKDF2-SHA256",
        iterations: PIN_PBKDF2_ITERATIONS,
        salt: saltB64,
        hash: derived,
      }
    : {
        v: 2,
        algo: "fnv1a-iterated-fallback",
        iterations: 50000,
        salt: saltB64,
        hash: fallbackIteratedHash(pin, saltB64, 50000),
      };
  return JSON.stringify(record);
}

async function legacyHashPin(pin: string): Promise<string> {
  const input = `growit-prime:pin:v1:${pin}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv1a_${(h >>> 0).toString(16)}`;
}

function parsePinRecord(raw: string): PinRecordV2 | null {
  try {
    const parsed = JSON.parse(raw) as PinRecordV2;
    if (
      parsed &&
      parsed.v === 2 &&
      typeof parsed.salt === "string" &&
      typeof parsed.hash === "string" &&
      typeof parsed.iterations === "number"
    ) {
      return parsed;
    }
  } catch {
    // legacy plain hash string
  }
  return null;
}

async function verifyPin(pin: string): Promise<{ ok: boolean; needsMigration: boolean }> {
  const record = parsePinRecord(privacyPinHash);
  if (record) {
    const iterations = Math.min(2000000, Math.max(1000, Math.floor(record.iterations)));
    let candidate: string | null = null;
    if (record.algo === "PBKDF2-SHA256") {
      candidate = await derivePinHashBase64(pin, base64ToBytes(record.salt), iterations);
    } else {
      candidate = fallbackIteratedHash(pin, record.salt, iterations);
    }
    return {
      ok: candidate !== null && constantTimeEqual(candidate, record.hash),
      needsMigration: false,
    };
  }
  const candidate = await legacyHashPin(pin);
  return { ok: constantTimeEqual(candidate, privacyPinHash), needsMigration: true };
}

async function migratePinRecordIfNeeded(pin: string, needsMigration: boolean): Promise<void> {
  if (!needsMigration) return;
  privacyPinHash = await createPinRecord(pin);
  try {
    localStorage.setItem(PRIVACY_PIN_KEY, privacyPinHash);
  } catch {
    // ignore storage errors; the in-memory record still applies
  }
}

function savePinAttempts(): void {
  try {
    localStorage.setItem(
      PRIVACY_PIN_ATTEMPTS_KEY,
      JSON.stringify({ failures: privacyPinFailures, lockedUntilMs: privacyPinLockedUntilMs })
    );
  } catch {
    // ignore
  }
}

function pinLockoutRemainingMs(): number {
  return Math.max(0, privacyPinLockedUntilMs - Date.now());
}

function pinLockoutMessage(): string {
  const secs = Math.ceil(pinLockoutRemainingMs() / 1000);
  return `Too many incorrect PIN attempts. Try again in ${secs} seconds.`;
}

function recordPinFailure(): string {
  privacyPinFailures += 1;
  if (privacyPinFailures >= 3) {
    const delaySecs = Math.min(300, 5 * 2 ** (privacyPinFailures - 3));
    privacyPinLockedUntilMs = Date.now() + delaySecs * 1000;
    savePinAttempts();
    return pinLockoutMessage();
  }
  savePinAttempts();
  return "Incorrect PIN. Try again.";
}

function recordPinSuccess(): void {
  privacyPinFailures = 0;
  privacyPinLockedUntilMs = 0;
  savePinAttempts();
}

export function getAccountCategory(providerId: string, uuid: string): Exclude<PrimeCategory, "all"> {
  return accountTags.get(accountTagKey(providerId, uuid)) ?? "personal";
}

export function cycleAccountCategory(providerId: string, uuid: string): Exclude<PrimeCategory, "all"> {
  const order: Array<Exclude<PrimeCategory, "all">> = ["personal", "work", "research", "creator"];
  const current = getAccountCategory(providerId, uuid);
  const next = order[(order.indexOf(current) + 1) % order.length];
  accountTags.set(accountTagKey(providerId, uuid), next);
  saveAccountTags();
  return next;
}

export function getActiveAccountsCategory(): PrimeCategory {
  return activeAccountsCategory;
}

export function setActiveAccountsCategory(cat: PrimeCategory): void {
  activeAccountsCategory = cat;
}

export function isPrivacyPinEnabled(): boolean {
  return Boolean(privacyPinHash);
}

export function isPrivacyLocked(): boolean {
  return privacyLocked && Boolean(privacyPinHash);
}

export function isPrivacyModalOpen(): boolean {
  return privacyModalOpen;
}

export function openPrivacyLockModal(): void {
  privacyModalMode = privacyPinHash ? "disable" : "setup";
  privacyDraftPin = "";
  privacyDraftConfirm = "";
  privacyModalError = "";
  privacyModalOpen = true;
}

export function lockWorkspaceNow(): boolean {
  if (!privacyPinHash) {
    openPrivacyLockModal();
    return false;
  }
  privacyLocked = true;
  privacyPinEntry = "";
  privacyPinError = "";
  return true;
}

// ---------------------------------------------------------------------------
// Crisp Official-Style Brand SVG Badges (works for built-in + custom AI sites)
// ---------------------------------------------------------------------------

export function detectAiBrandKey(provider: Pick<ProviderInfo, "id" | "name" | "shortName" | "entryUrl">): string | null {
  const haystack = `${provider.id} ${provider.name} ${provider.shortName} ${provider.entryUrl || ""}`.toLowerCase();
  if (haystack.includes("chatgpt") || haystack.includes("openai")) return "chatgpt";
  if (haystack.includes("claude") || haystack.includes("anthropic")) return "claude";
  if (haystack.includes("gemini")) return "gemini";
  if (haystack.includes("deepseek")) return "deepseek";
  if (haystack.includes("grok") || haystack.includes("x.ai")) return "grok";
  if (haystack.includes("manus")) return "manus";
  if (haystack.includes("perplexity")) return "perplexity";
  if (haystack.includes("kimi") || haystack.includes("moonshot")) return "kimi";
  if (provider.id === "muse" || haystack.includes("muse")) return "muse";
  return null;
}

export function renderAiBrandSvg(brandKey: string, extraClass = ""): string {
  const cls = `ph-brand-badge ph-brand-${escapeHtml(brandKey)} ${escapeHtml(extraClass)}`.trim();
  switch (brandKey) {
    case "muse":
      return `<span class="${cls}" aria-hidden="true"><img src="/logos/muse.png" alt="Muse" class="ph-brand-img" draggable="false" /></span>`;
    case "chatgpt":
      return `<span class="${cls}" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.1"/><path d="M12 3.2a4.6 4.6 0 0 1 4.4 3.2A4.6 4.6 0 0 1 20.3 12a4.6 4.6 0 0 1-3.9 5.6A4.6 4.6 0 0 1 12 20.8a4.6 4.6 0 0 1-4.4-3.2A4.6 4.6 0 0 1 3.7 12a4.6 4.6 0 0 1 3.9-5.6A4.6 4.6 0 0 1 12 3.2z"/></svg></span>`;
    case "claude":
      return `<span class="${cls}" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="5.6" y1="5.6" x2="18.4" y2="18.4"/><line x1="18.4" y1="5.6" x2="5.6" y2="18.4"/></svg></span>`;
    case "gemini":
      return `<span class="${cls}" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10z"/></svg></span>`;
    case "deepseek":
      return `<span class="${cls}" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14c1.5-4.5 5-7 9-7 3.5 0 6 2 7 5-2 4-5.5 6-10 6-2.5 0-4.6-.8-6-2z"/><circle cx="15.5" cy="11.5" r="1.2" fill="currentColor" stroke="none"/></svg></span>`;
    case "grok":
      return `<span class="${cls}" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="12" cy="12" r="7.5"/><line x1="6" y1="18" x2="18.5" y2="5.5"/></svg></span>`;
    case "manus":
      return `<span class="${cls}" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18V7l5 6 3-4 3 4 5-6v11"/></svg></span>`;
    case "perplexity":
      return `<span class="${cls}" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7l7 5 7-5"/><path d="M5 17l7-5 7 5"/><rect x="5" y="7" width="14" height="10" rx="1"/></svg></span>`;
    case "kimi":
      return `<span class="${cls}" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M7 5v14"/><path d="M17 5l-7 7 7 7"/></svg></span>`;
    default:
      return `<span class="ph-brand-badge ph-brand-custom ${escapeHtml(extraClass)}" aria-hidden="true">${escapeHtml(brandKey.slice(0, 1).toUpperCase())}</span>`;
  }
}

export function renderProviderBrandBadge(provider: ProviderInfo, extraClass = ""): string | null {
  const key = detectAiBrandKey(provider);
  if (!key) return null;
  return renderAiBrandSvg(key, extraClass);
}

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

export const ICON_PH_HOME = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5"/></svg>`;
export const ICON_PH_ACCOUNTS = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9.5" cy="10.5" r="2.2"/><path d="M6.2 16.5c.8-1.7 2-2.5 3.3-2.5s2.5.8 3.3 2.5"/><line x1="15" y1="9.5" x2="18.5" y2="9.5"/><line x1="15" y1="13.5" x2="18.5" y2="13.5"/></svg>`;
export const ICON_PH_BROADCAST = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M5.2 5.2a9.5 9.5 0 0 0 0 13.6"/><path d="M18.8 5.2a9.5 9.5 0 0 1 0 13.6"/></svg>`;
export const ICON_PH_COMPARE = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="8" height="16" rx="2"/><rect x="13" y="4" width="8" height="16" rx="2"/></svg>`;
export const ICON_PH_LOCK = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/></svg>`;
const ICON_PH_PLUS = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
const ICON_PH_SPARK = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>`;
const ICON_PH_THEME = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`;
const ICON_PH_COPY = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const ICON_PH_EXTERNAL = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;

// ---------------------------------------------------------------------------
// Shared Category Filter Bar (usable in Accounts tab too)
// ---------------------------------------------------------------------------

export function renderCategoryFilterBar(
  state: ManagerSnapshot,
  selected: PrimeCategory,
  scope: "home" | "accounts"
): string {
  const counts = new Map<PrimeCategory, number>();
  counts.set("all", state.accounts.length);
  for (const acc of state.accounts) {
    const cat = getAccountCategory(acc.providerId, acc.uuid);
    counts.set(cat, (counts.get(cat) ?? 0) + 1);
  }
  return `
    <div class="ph-cat-bar" role="tablist" aria-label="Account Categories">
      ${PRIME_CATEGORIES.map((c) => {
        const cnt = counts.get(c.id) ?? 0;
        const active = selected === c.id;
        return `<button class="ph-cat-pill ${active ? "active" : ""}" data-ph-cat-scope="${scope}" data-ph-cat="${c.id}" type="button" role="tab" aria-selected="${active ? "true" : "false"}">${escapeHtml(c.label)}<span class="ph-cat-count">${cnt}</span></button>`;
      }).join("")}
    </div>
  `;
}

// ---------------------------------------------------------------------------
// 1. HOME HUB VIEW (Mobile + Desktop)
// ---------------------------------------------------------------------------

function countConnectedAccounts(state: ManagerSnapshot): number {
  return state.accounts.filter((a) => a.authState === "authenticated").length;
}

function countActivePlatforms(state: ManagerSnapshot): number {
  const ids = new Set<string>();
  for (const acc of state.accounts) {
    ids.add(acc.providerId);
  }
  return ids.size;
}

function formatCategoryLabel(cat: Exclude<PrimeCategory, "all">): string {
  return cat.charAt(0).toUpperCase() + cat.slice(1);
}

function renderHubAccountCard(
  state: ManagerSnapshot,
  acc: AccountRecord,
  providerMap: Map<string, ProviderInfo>,
  isNative: boolean
): string {
  const prov = providerMap.get(acc.providerId);
  const provName = prov?.shortName || prov?.name || acc.providerId;
  const brandKey = prov ? detectAiBrandKey(prov) : null;
  const badgeHtml = brandKey
    ? renderAiBrandSvg(brandKey, "ph-card-brand")
    : `<span class="ph-brand-badge ph-brand-custom ph-card-brand">${escapeHtml(provName.slice(0, 1).toUpperCase())}</span>`;
  const cat = getAccountCategory(acc.providerId, acc.uuid);
  const isConnected = acc.authState === "authenticated";
  const isActive =
    state.activeAccount?.providerId === acc.providerId && state.activeAccount?.uuid === acc.uuid;
  const quotaPct = typeof acc.quotaPercent === "number" ? Math.min(100, Math.max(0, acc.quotaPercent)) : null;

  return `
    <div class="ph-account-card ${isActive ? "is-active" : ""}" data-ph-open-provider="${escapeHtml(acc.providerId)}" data-ph-open-uuid="${escapeHtml(acc.uuid)}" role="button" tabindex="0">
      <div class="ph-account-avatar-wrap">
        ${badgeHtml}
        <span class="ph-status-dot ${isConnected ? "online" : "idle"}" title="${isConnected ? "Connected" : "Sign in needed"}"></span>
      </div>
      <div class="ph-account-main">
        <div class="ph-account-top">
          <span class="ph-account-name">${escapeHtml(acc.alias)}</span>
          ${isActive ? `<span class="ph-live-chip">Current</span>` : ""}
        </div>
        <div class="ph-account-meta">
          <span class="ph-provider-pill">${escapeHtml(provName)}</span>
          <button class="ph-tag-pill ph-tag-${cat}" data-ph-cycle-tag-provider="${escapeHtml(acc.providerId)}" data-ph-cycle-tag-uuid="${escapeHtml(acc.uuid)}" title="Tap to switch category" type="button">${escapeHtml(formatCategoryLabel(cat))}</button>
          <span class="ph-mode-text">${isNative ? "Native" : "Isolated"}</span>
        </div>
        <div class="ph-account-status-row">
          <span class="ph-conn-text ${isConnected ? "is-ok" : ""}">
            ${isConnected ? "Connected · Session saved" : "Open to sign in"}
          </span>
          ${
            quotaPct !== null
              ? `<span class="ph-quota-inline"><span class="ph-quota-bar"><span class="ph-quota-fill" style="width:${quotaPct}%"></span></span><span>${quotaPct}%</span></span>`
              : ""
          }
        </div>
      </div>
      <span class="ph-account-chevron" aria-hidden="true">›</span>
    </div>
  `;
}

export function renderPrimeHomeView(
  state: ManagerSnapshot,
  variant: "mobile" | "desktop",
  isNativeFn: (acc: AccountRecord) => boolean
): string {
  const providerMap = new Map(state.providers.map((p) => [p.id, p]));
  const totalAccounts = state.accounts.length;
  const connected = countConnectedAccounts(state);
  const platforms = countActivePlatforms(state);
  const pinEnabled = isPrivacyPinEnabled();

  const filteredAccounts = state.accounts.filter((acc) => {
    if (activeHomeCategory === "all") return true;
    return getAccountCategory(acc.providerId, acc.uuid) === activeHomeCategory;
  });

  const presetCounts = new Map<string, number>();
  for (const acc of state.accounts) {
    const prov = providerMap.get(acc.providerId);
    const key = prov ? detectAiBrandKey(prov) : acc.providerId;
    if (key) {
      presetCounts.set(key, (presetCounts.get(key) ?? 0) + 1);
    }
  }

  return `
    <div class="ph-root ph-home-view ph-variant-${variant}">
      ${
        variant === "mobile"
          ? `
        <header class="ph-mobile-topbar">
          <div class="ph-brand-lockup">
            <img src="/growit-prime-logo-rounded.png" alt="Growit Prime" class="ph-app-mark" draggable="false" />
            <div>
              <div class="ph-app-title">Growit Prime</div>
              <div class="ph-app-subtitle">All AI accounts, one workspace</div>
            </div>
          </div>
          <div class="ph-topbar-actions">
            <span class="ph-unlimited-badge">∞ Unlimited</span>
            <button class="ph-icon-btn ${pinEnabled ? "is-armed" : ""}" data-ph-action="lock" title="${pinEnabled ? "Lock workspace" : "Set Privacy PIN"}" type="button">${ICON_PH_LOCK}</button>
          </div>
        </header>
      `
          : `
        <header class="ph-desktop-header">
          <div class="ph-brand-lockup">
            <img src="/growit-prime-logo-rounded.png" alt="Growit Prime" class="ph-app-mark" draggable="false" />
            <div>
              <h1 class="ph-desktop-title">Prime Workspace</h1>
              <p class="ph-desktop-sub">Unlimited isolated AI accounts · Muse, ChatGPT, Gemini, Claude, DeepSeek, Grok &amp; Manus</p>
            </div>
          </div>
          <div class="ph-topbar-actions">
            <span class="ph-unlimited-badge">∞ Unlimited · Free</span>
            <button class="ph-btn ph-btn-ghost" data-ph-action="lock" type="button">${ICON_PH_LOCK}<span>${pinEnabled ? "Lock Now" : "Privacy Lock"}</span></button>
            <button class="ph-btn ph-btn-primary" data-ph-action="add-account" type="button">${ICON_PH_PLUS}<span>Add Account</span></button>
          </div>
        </header>
      `
      }

      <div class="ph-scroll mobile-im-scroll">
        <section class="ph-hero-card">
          <div class="ph-hero-head">
            <div>
              <div class="ph-hero-title">Your AI Workspace</div>
              <div class="ph-hero-sub">Tap any account to jump straight into its isolated session.</div>
            </div>
            <button class="ph-hero-add-btn" data-ph-action="toggle-quick-add" type="button">
              ${ICON_PH_PLUS}<span>Add AI</span>
            </button>
          </div>
          <div class="ph-metrics-grid">
            <div class="ph-metric">
              <div class="ph-metric-val">${totalAccounts}<span class="ph-metric-inf">/∞</span></div>
              <div class="ph-metric-label">Accounts</div>
            </div>
            <div class="ph-metric">
              <div class="ph-metric-val is-ok">${connected}</div>
              <div class="ph-metric-label">Connected</div>
            </div>
            <div class="ph-metric">
              <div class="ph-metric-val">${platforms}</div>
              <div class="ph-metric-label">Platforms</div>
            </div>
            <button class="ph-metric ph-metric-btn" data-ph-action="lock" type="button">
              <div class="ph-metric-val ${pinEnabled ? "is-ok" : ""}">${pinEnabled ? "On" : "Off"}</div>
              <div class="ph-metric-label">PIN Lock</div>
            </button>
          </div>
        </section>

        ${
          quickAddPickerOpen
            ? `
          <section class="ph-quickadd-drawer">
            <div class="ph-section-head">
              <span class="ph-section-title">Choose an AI platform to launch or add</span>
              <button class="ph-link-btn" data-ph-action="custom-site" type="button">+ Custom URL</button>
            </div>
            <div class="ph-preset-grid">
              ${PRIME_AI_PRESETS.map((p) => {
                const cnt = presetCounts.get(p.id) ?? 0;
                return `
                  <button class="ph-preset-card" data-ph-launch-preset="${escapeHtml(p.id)}" type="button">
                    ${renderAiBrandSvg(p.id, "ph-preset-icon")}
                    <div class="ph-preset-text">
                      <div class="ph-preset-name">${escapeHtml(p.name)}</div>
                      <div class="ph-preset-sub">${cnt > 0 ? `${cnt} account${cnt > 1 ? "s" : ""}` : escapeHtml(p.tagline)}</div>
                    </div>
                  </button>
                `;
              }).join("")}
            </div>
          </section>
        `
            : ""
        }

        <section class="ph-section">
          <div class="ph-section-head">
            <span class="ph-section-title">Quick Actions</span>
            <button class="ph-link-btn" data-ph-action="goto-accounts" type="button">Manage all →</button>
          </div>
          <div class="ph-actions-grid">
            <button class="ph-action-tile" data-ph-action="goto-accounts" type="button">
              <span class="ph-action-icon ph-ic-blue">${ICON_PH_ACCOUNTS}</span>
              <span class="ph-action-label">Accounts</span>
            </button>
            <button class="ph-action-tile" data-ph-action="prompts" type="button">
              <span class="ph-action-icon ph-ic-emerald">${ICON_PH_SPARK}</span>
              <span class="ph-action-label">Prompts</span>
            </button>
            <button class="ph-action-tile" data-ph-action="goto-broadcast" type="button">
              <span class="ph-action-icon ph-ic-cyan">${ICON_PH_BROADCAST}</span>
              <span class="ph-action-label">Broadcast</span>
            </button>
            <button class="ph-action-tile" data-ph-action="goto-compare" type="button">
              <span class="ph-action-icon ph-ic-amber">${ICON_PH_COMPARE}</span>
              <span class="ph-action-label">Compare</span>
            </button>
            <button class="ph-action-tile" data-ph-action="theme" type="button">
              <span class="ph-action-icon ph-ic-slate">${ICON_PH_THEME}</span>
              <span class="ph-action-label">Themes</span>
            </button>
            <button class="ph-action-tile" data-ph-action="lock-settings" type="button">
              <span class="ph-action-icon ph-ic-rose">${ICON_PH_LOCK}</span>
              <span class="ph-action-label">Privacy Lock</span>
            </button>
          </div>
        </section>

        <section class="ph-section">
          <div class="ph-section-head">
            <span class="ph-section-title">AI Platforms</span>
            <button class="ph-link-btn" data-ph-action="custom-site" type="button">+ Custom Site</button>
          </div>
          <div class="ph-platforms-strip">
            ${PRIME_AI_PRESETS.map((p) => {
              const cnt = presetCounts.get(p.id) ?? 0;
              return `
                <button class="ph-platform-chip ${cnt > 0 ? "has-accounts" : ""}" data-ph-launch-preset="${escapeHtml(p.id)}" type="button">
                  ${renderAiBrandSvg(p.id, "ph-chip-icon")}
                  <span class="ph-chip-name">${escapeHtml(p.name)}</span>
                  ${cnt > 0 ? `<span class="ph-chip-count">${cnt}</span>` : `<span class="ph-chip-plus">+</span>`}
                </button>
              `;
            }).join("")}
          </div>
        </section>

        <section class="ph-section">
          <div class="ph-section-head">
            <span class="ph-section-title">Your Accounts (${filteredAccounts.length})</span>
            <button class="ph-pill-cta" data-ph-action="add-account" type="button">${ICON_PH_PLUS}<span>Add Account</span></button>
          </div>
          ${renderCategoryFilterBar(state, activeHomeCategory, "home")}
          ${
            filteredAccounts.length === 0
              ? `
            <div class="ph-empty-card">
              <div class="ph-empty-title">${activeHomeCategory === "all" ? "No AI accounts yet" : `No accounts in ${formatCategoryLabel(activeHomeCategory)}`}</div>
              <div class="ph-empty-sub">${activeHomeCategory === "all" ? "Tap any AI platform above or click Add Account to create your first isolated workspace." : "Tap any account's tag pill to move it into this category, or switch back to All."}</div>
              <div class="ph-empty-actions">
                ${activeHomeCategory !== "all" ? `<button class="ph-btn ph-btn-ghost" data-ph-cat-scope="home" data-ph-cat="all" type="button">Show All</button>` : ""}
                <button class="ph-btn ph-btn-primary" data-ph-action="add-account" type="button">${ICON_PH_PLUS}<span>Add AI Account</span></button>
              </div>
            </div>
          `
              : `
            <div class="ph-accounts-grid">
              ${filteredAccounts
                .map((acc) => renderHubAccountCard(state, acc, providerMap, isNativeFn(acc)))
                .join("")}
            </div>
          `
          }
        </section>
      </div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// 2. BROADCAST VIEW (1 Prompt -> Multiple AI Accounts)
// ---------------------------------------------------------------------------

export function renderPrimeBroadcastView(
  state: ManagerSnapshot,
  variant: "mobile" | "desktop",
  isNativeFn: (acc: AccountRecord) => boolean
): string {
  const providerMap = new Map(state.providers.map((p) => [p.id, p]));
  // Auto-select all accounts once if nothing selected yet
  if (broadcastSelectedKeys.size === 0 && state.accounts.length > 0 && broadcastResults.length === 0) {
    for (const acc of state.accounts.slice(0, 6)) {
      broadcastSelectedKeys.add(accountTagKey(acc.providerId, acc.uuid));
    }
  }

  const validKeys = new Set(state.accounts.map((a) => accountTagKey(a.providerId, a.uuid)));
  for (const k of Array.from(broadcastSelectedKeys)) {
    if (!validKeys.has(k)) broadcastSelectedKeys.delete(k);
  }

  const templates = state.promptTemplates ?? [];
  const selectedCount = broadcastSelectedKeys.size;

  return `
    <div class="ph-root ph-broadcast-view ph-variant-${variant}">
      <header class="${variant === "mobile" ? "ph-mobile-topbar" : "ph-desktop-header"}">
        <div>
          <div class="${variant === "mobile" ? "ph-app-title" : "ph-desktop-title"}">Broadcast</div>
          <div class="${variant === "mobile" ? "ph-app-subtitle" : "ph-desktop-sub"}">Send one prompt across multiple AI accounts at once</div>
        </div>
        <div class="ph-topbar-actions">
          <button class="ph-btn ph-btn-ghost" data-ph-broadcast-select="all" type="button">Select All</button>
          <button class="ph-btn ph-btn-ghost" data-ph-broadcast-select="clear" type="button">Clear</button>
        </div>
      </header>

      <div class="ph-scroll mobile-im-scroll">
        <section class="ph-card">
          <div class="ph-section-head">
            <span class="ph-section-title">Target Accounts (${selectedCount} selected)</span>
            <button class="ph-link-btn" data-ph-broadcast-select="connected" type="button">Connected only</button>
          </div>
          ${
            state.accounts.length === 0
              ? `<div class="ph-empty-inline">Add at least one AI account first to start broadcasting. <button class="ph-link-btn" data-ph-action="add-account" type="button">+ Add Account</button></div>`
              : `
            <div class="ph-select-grid">
              ${state.accounts
                .map((acc) => {
                  const key = accountTagKey(acc.providerId, acc.uuid);
                  const checked = broadcastSelectedKeys.has(key);
                  const prov = providerMap.get(acc.providerId);
                  const brandKey = prov ? detectAiBrandKey(prov) : null;
                  const native = isNativeFn(acc);
                  return `
                    <button class="ph-target-chip ${checked ? "is-selected" : ""}" data-ph-broadcast-toggle="${escapeHtml(key)}" type="button">
                      ${brandKey ? renderAiBrandSvg(brandKey, "ph-target-icon") : `<span class="ph-brand-badge ph-brand-custom ph-target-icon">${escapeHtml((prov?.shortName || "A").slice(0, 1))}</span>`}
                      <span class="ph-target-meta">
                        <span class="ph-target-name">${escapeHtml(acc.alias)}</span>
                        <span class="ph-target-sub">${escapeHtml(prov?.shortName || acc.providerId)} · ${native ? "Auto-send" : "Copy & Open"}</span>
                      </span>
                      <span class="ph-check-pill">${checked ? "✓" : ""}</span>
                    </button>
                  `;
                })
                .join("")}
            </div>
          `
          }
        </section>

        <section class="ph-card">
          <div class="ph-section-head">
            <span class="ph-section-title">Prompt</span>
            <button class="ph-link-btn" data-ph-action="prompts" type="button">Manage Templates</button>
          </div>
          ${
            templates.length > 0
              ? `
            <div class="ph-template-strip">
              ${templates
                .slice(0, 8)
                .map((tpl) => {
                  const enTitles: Record<string, string> = {
                    "总结核心要点": "Summarize Key Points",
                    "中英专业翻译": "Translate Text",
                    "代码审查与优化": "Code Review & Fix",
                    "润色与精简表达": "Polish & Refine",
                  };
                  const enContent: Record<string, string> = {
                    "builtin-sum": "Summarize the key takeaways, important facts, and action items in clear bullet points:\n",
                    "builtin-tr": "Translate the following text naturally and accurately while preserving technical terms:\n",
                    "builtin-code": "Review the following code or error log, identify bugs or bottlenecks, and provide a clean ready-to-run fix:\n",
                    "builtin-polish": "Rewrite and polish the following text to be clearer, sharper, and more professional without changing its meaning:\n",
                  };
                  const label = enTitles[tpl.title] ?? tpl.title;
                  const content = enTitles[tpl.title] && enContent[tpl.id] ? enContent[tpl.id] : tpl.content;
                  return `<button class="ph-tpl-chip" data-ph-broadcast-tpl="${escapeHtml(content)}" type="button">/${escapeHtml(tpl.shortcut)} · ${escapeHtml(label)}</button>`;
                })
                .join("")}
            </div>
          `
              : ""
          }
          <textarea id="ph-broadcast-input" class="ph-textarea" rows="4" placeholder="Write one prompt to send to all selected AI accounts...">${escapeHtml(broadcastPrompt)}</textarea>
          <div class="ph-composer-footer">
            <span class="ph-char-hint">Native accounts send directly · Web accounts copy to clipboard for 1-tap launch</span>
            <button id="ph-broadcast-send-btn" class="ph-btn ph-btn-primary" type="button" ${broadcastRunning || selectedCount === 0 || !broadcastPrompt.trim() ? "disabled" : ""}>
              ${ICON_PH_BROADCAST}<span>${broadcastRunning ? "Broadcasting..." : `Broadcast (${selectedCount})`}</span>
            </button>
          </div>
        </section>

        ${
          broadcastResults.length > 0
            ? `
          <section class="ph-card">
            <div class="ph-section-head">
              <span class="ph-section-title">Delivery Queue (${broadcastResults.length})</span>
              <button class="ph-link-btn" data-ph-copy-text="${escapeHtml(broadcastPrompt)}" type="button">${ICON_PH_COPY} Copy Prompt</button>
            </div>
            <div class="ph-result-list">
              ${broadcastResults
                .map(
                  (r) => `
                <div class="ph-result-row is-${r.status}">
                  <div class="ph-result-main">
                    <div class="ph-result-top">
                      <span class="ph-result-name">${escapeHtml(r.alias)}</span>
                      <span class="ph-provider-pill">${escapeHtml(r.providerName)}</span>
                      <span class="ph-status-pill is-${r.status}">${
                        r.status === "sent"
                          ? "Sent ✓"
                          : r.status === "sending"
                            ? "Sending..."
                            : r.status === "opened"
                              ? "Opened ✓"
                              : r.status === "error"
                                ? "Error"
                                : "Ready to paste"
                      }</span>
                    </div>
                    ${
                      r.replyPreview
                        ? `<div class="ph-result-preview">${escapeHtml(r.replyPreview)}</div>`
                        : r.errorText
                          ? `<div class="ph-result-preview is-err">${escapeHtml(r.errorText)}</div>`
                          : `<div class="ph-result-preview">Prompt copied to clipboard — tap Open to paste into this isolated session.</div>`
                    }
                  </div>
                  <button class="ph-btn ph-btn-sm" data-ph-broadcast-open-provider="${escapeHtml(r.providerId)}" data-ph-broadcast-open-uuid="${escapeHtml(r.uuid)}" type="button">
                    ${ICON_PH_EXTERNAL}<span>Open</span>
                  </button>
                </div>
              `
                )
                .join("")}
            </div>
          </section>
        `
            : ""
        }

        ${
          broadcastHistory.length > 0
            ? `
          <section class="ph-card">
            <div class="ph-section-head">
              <span class="ph-section-title">Recent Broadcasts</span>
              <button class="ph-link-btn" data-ph-broadcast-clear-history="1" type="button">Clear</button>
            </div>
            <div class="ph-history-list">
              ${broadcastHistory
                .map(
                  (item) => `
                <div class="ph-history-row">
                  <div class="ph-history-body">
                    <div class="ph-history-prompt">${escapeHtml(item.prompt)}</div>
                    <div class="ph-history-meta">${item.targetCount} accounts · ${escapeHtml(item.targetNames.slice(0, 3).join(", "))}${item.targetNames.length > 3 ? ` +${item.targetNames.length - 3}` : ""}</div>
                  </div>
                  <button class="ph-btn ph-btn-sm ph-btn-ghost" data-ph-broadcast-reuse="${escapeHtml(item.prompt)}" type="button">Reuse</button>
                </div>
              `
                )
                .join("")}
            </div>
          </section>
        `
            : ""
        }
      </div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// 3. SIDE-BY-SIDE COMPARE VIEW
// ---------------------------------------------------------------------------

export function renderPrimeCompareView(
  state: ManagerSnapshot,
  variant: "mobile" | "desktop",
  isNativeFn: (acc: AccountRecord) => boolean
): string {
  const providerMap = new Map(state.providers.map((p) => [p.id, p]));
  if (compareSelectedKeys.size === 0 && state.accounts.length > 0) {
    for (const acc of state.accounts.slice(0, 2)) {
      compareSelectedKeys.add(accountTagKey(acc.providerId, acc.uuid));
    }
  }
  const validKeys = new Set(state.accounts.map((a) => accountTagKey(a.providerId, a.uuid)));
  for (const k of Array.from(compareSelectedKeys)) {
    if (!validKeys.has(k)) compareSelectedKeys.delete(k);
  }

  const selectedCount = compareSelectedKeys.size;
  if (compareColumns.length > 0 && !compareColumns.some((c) => c.key === compareMobileActiveKey)) {
    compareMobileActiveKey = compareColumns[0].key;
  }

  return `
    <div class="ph-root ph-compare-view ph-variant-${variant}">
      <header class="${variant === "mobile" ? "ph-mobile-topbar" : "ph-desktop-header"}">
        <div>
          <div class="${variant === "mobile" ? "ph-app-title" : "ph-desktop-title"}">Compare AI Answers</div>
          <div class="${variant === "mobile" ? "ph-app-subtitle" : "ph-desktop-sub"}">Run one prompt across 2–4 AI accounts and compare side by side</div>
        </div>
      </header>

      <div class="ph-scroll mobile-im-scroll">
        <section class="ph-card">
          <div class="ph-section-head">
            <span class="ph-section-title">Select 2–4 Accounts to Compare (${selectedCount}/4)</span>
          </div>
          ${
            state.accounts.length < 1
              ? `<div class="ph-empty-inline">Add AI accounts first to compare responses side by side.</div>`
              : `
            <div class="ph-select-grid">
              ${state.accounts
                .map((acc) => {
                  const key = accountTagKey(acc.providerId, acc.uuid);
                  const checked = compareSelectedKeys.has(key);
                  const prov = providerMap.get(acc.providerId);
                  const brandKey = prov ? detectAiBrandKey(prov) : null;
                  const native = isNativeFn(acc);
                  return `
                    <button class="ph-target-chip ${checked ? "is-selected" : ""}" data-ph-compare-toggle="${escapeHtml(key)}" type="button">
                      ${brandKey ? renderAiBrandSvg(brandKey, "ph-target-icon") : `<span class="ph-brand-badge ph-brand-custom ph-target-icon">${escapeHtml((prov?.shortName || "A").slice(0, 1))}</span>`}
                      <span class="ph-target-meta">
                        <span class="ph-target-name">${escapeHtml(acc.alias)}</span>
                        <span class="ph-target-sub">${escapeHtml(prov?.shortName || acc.providerId)} · ${native ? "Live reply" : "Web capture"}</span>
                      </span>
                      <span class="ph-check-pill">${checked ? "✓" : ""}</span>
                    </button>
                  `;
                })
                .join("")}
            </div>
          `
          }
        </section>

        <section class="ph-card">
          <textarea id="ph-compare-input" class="ph-textarea" rows="3" placeholder="Ask a question to compare answers side by side (e.g. Write a viral hook for my new app)...">${escapeHtml(comparePrompt)}</textarea>
          <div class="ph-composer-footer">
            <span class="ph-char-hint">Save the best side-by-side comparison straight to Notes</span>
            <div class="ph-footer-btns">
              ${
                compareColumns.some((c) => c.responseText.trim().length > 0)
                  ? `<button id="ph-compare-save-note-btn" class="ph-btn ph-btn-ghost" type="button">Save to Notes</button>`
                  : ""
              }
              <button id="ph-compare-run-btn" class="ph-btn ph-btn-primary" type="button" ${compareRunning || selectedCount === 0 || !comparePrompt.trim() ? "disabled" : ""}>
                ${ICON_PH_COMPARE}<span>${compareRunning ? "Comparing..." : `Compare (${selectedCount})`}</span>
              </button>
            </div>
          </div>
        </section>

        ${
          compareColumns.length > 0
            ? `
          ${
            variant === "mobile" && compareColumns.length > 1
              ? `
            <div class="ph-compare-mob-tabs">
              ${compareColumns
                .map(
                  (col) =>
                    `<button class="ph-cat-pill ${compareMobileActiveKey === col.key ? "active" : ""}" data-ph-compare-mob-tab="${escapeHtml(col.key)}" type="button">${escapeHtml(col.alias)}</button>`
                )
                .join("")}
            </div>
          `
              : ""
          }
          <div class="ph-compare-grid cols-${Math.min(4, Math.max(1, compareColumns.length))}">
            ${compareColumns
              .map((col) => {
                const hiddenMobile =
                  variant === "mobile" && compareColumns.length > 1 && compareMobileActiveKey !== col.key;
                const words = col.responseText.trim()
                  ? col.responseText.trim().split(/\s+/).length
                  : 0;
                return `
                  <article class="ph-compare-col ${hiddenMobile ? "is-mob-hidden" : ""}">
                    <header class="ph-compare-col-head">
                      <div>
                        <div class="ph-compare-col-title">${escapeHtml(col.alias)}</div>
                        <div class="ph-compare-col-sub">${escapeHtml(col.providerName)}${col.elapsedMs ? ` · ${(col.elapsedMs / 1000).toFixed(1)}s` : ""}${words > 0 ? ` · ${words} words` : ""}</div>
                      </div>
                      <div class="ph-compare-col-actions">
                        ${
                          col.responseText.trim()
                            ? `<button class="ph-btn ph-btn-sm ph-btn-ghost" data-ph-copy-text="${escapeHtml(col.responseText)}" type="button">${ICON_PH_COPY}</button>`
                            : ""
                        }
                        <button class="ph-btn ph-btn-sm" data-ph-open-provider="${escapeHtml(col.providerId)}" data-ph-open-uuid="${escapeHtml(col.uuid)}" type="button">${ICON_PH_EXTERNAL}<span>Open</span></button>
                      </div>
                    </header>
                    <div class="ph-compare-col-body">
                      ${
                        col.status === "running"
                          ? `<div class="ph-compare-loading">Waiting for ${escapeHtml(col.alias)} response...</div>`
                          : col.status === "error"
                            ? `<div class="ph-compare-err">${escapeHtml(col.errorText || "Failed to fetch response")}</div>`
                            : col.mode === "web"
                              ? `
                                <div class="ph-compare-web-hint">Prompt copied! Tap <strong>Open</strong> to run it in ${escapeHtml(col.providerName)}, then paste its reply below to compare &amp; save:</div>
                                <textarea class="ph-compare-paste" data-ph-compare-paste="${escapeHtml(col.key)}" rows="6" placeholder="Paste ${escapeHtml(col.alias)}'s answer here...">${escapeHtml(col.responseText)}</textarea>
                              `
                              : `<div class="ph-compare-answer">${escapeHtml(col.responseText || "No response yet.")}</div>`
                      }
                    </div>
                  </article>
                `;
              })
              .join("")}
          </div>
        `
            : ""
        }
      </div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// 4. PRIVACY PIN LOCK OVERLAY & SETUP MODAL
// ---------------------------------------------------------------------------

export function renderPrivacyLockOverlay(): string {
  if (!isPrivacyLocked()) return "";
  const dots = [0, 1, 2, 3]
    .map((i) => `<span class="ph-pin-dot ${i < privacyPinEntry.length ? "filled" : ""}"></span>`)
    .join("");
  const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];
  return `
    <div class="ph-lock-overlay" role="dialog" aria-modal="true" aria-label="Growit Prime Privacy Lock">
      <div class="ph-lock-card">
        <img src="/growit-prime-logo-rounded.png" alt="Growit Prime" class="ph-lock-logo" draggable="false" />
        <h2 class="ph-lock-title">Growit Prime Locked</h2>
        <p class="ph-lock-sub">Enter your 4-digit PIN to unlock this screen. The PIN only locks the screen. It does not encrypt your accounts or data.</p>
        <div class="ph-pin-dots">${dots}</div>
        ${privacyPinError || pinLockoutRemainingMs() > 0 ? `<div class="ph-pin-err">${escapeHtml(privacyPinError || pinLockoutMessage())}</div>` : `<div class="ph-pin-err-spacer"></div>`}
        <div class="ph-keypad">
          ${digits
            .map((d) => {
              if (!d) return `<span class="ph-key-empty"></span>`;
              if (d === "⌫") {
                return `<button class="ph-key-btn ph-key-del" data-ph-pin-key="back" type="button" aria-label="Backspace">⌫</button>`;
              }
              return `<button class="ph-key-btn" data-ph-pin-key="${d}" type="button">${d}</button>`;
            })
            .join("")}
        </div>
      </div>
    </div>
  `;
}

export function renderPrivacyPinModal(): string {
  if (!privacyModalOpen) return "";
  const isDisable = privacyModalMode === "disable";
  return `
    <div class="ph-modal-backdrop" data-ph-pin-modal-close="1" role="dialog" aria-modal="true" aria-label="Privacy Lock Settings">
      <div class="ph-modal-card" data-ph-modal-stop="1">
        <div class="ph-modal-head">
          <div class="ph-modal-title">${ICON_PH_LOCK}<span>${isDisable ? "Privacy PIN Lock Active" : "Set 4-Digit Privacy Lock"}</span></div>
          <button class="ph-icon-btn" data-ph-pin-modal-close="1" type="button" aria-label="Close">✕</button>
        </div>
        <p class="ph-modal-sub">${
          isDisable
            ? "A local 4-digit PIN locks this app screen on launch. It only locks the screen. It does not encrypt your accounts, cookies or data, and it does not protect files on this device."
            : "Set a local 4-digit PIN to lock this app screen. It only locks the screen. It does not encrypt your accounts, cookies or data, and it does not protect files on this device."
        }</p>
        ${
          isDisable
            ? `
          <div class="ph-modal-field">
            <label class="ph-label" for="ph-pin-cur-input">Enter current 4-digit PIN to remove lock</label>
            <input id="ph-pin-cur-input" class="ph-input" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]*" placeholder="••••" value="${escapeHtml(privacyDraftPin)}" />
          </div>
          ${privacyModalError ? `<div class="ph-pin-err">${escapeHtml(privacyModalError)}</div>` : ""}
          <div class="ph-modal-actions">
            <button id="ph-pin-lock-now-btn" class="ph-btn ph-btn-ghost" type="button">Lock Now</button>
            <button id="ph-pin-remove-btn" class="ph-btn ph-btn-danger" type="button">Disable PIN</button>
          </div>
        `
            : `
          <div class="ph-modal-field">
            <label class="ph-label" for="ph-pin-new-input">New 4-digit PIN</label>
            <input id="ph-pin-new-input" class="ph-input" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]*" placeholder="••••" value="${escapeHtml(privacyDraftPin)}" />
          </div>
          <div class="ph-modal-field">
            <label class="ph-label" for="ph-pin-confirm-input">Confirm 4-digit PIN</label>
            <input id="ph-pin-confirm-input" class="ph-input" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]*" placeholder="••••" value="${escapeHtml(privacyDraftConfirm)}" />
          </div>
          ${privacyModalError ? `<div class="ph-pin-err">${escapeHtml(privacyModalError)}</div>` : ""}
          <div class="ph-modal-actions">
            <button class="ph-btn ph-btn-ghost" data-ph-pin-modal-close="1" type="button">Cancel</button>
            <button id="ph-pin-save-btn" class="ph-btn ph-btn-primary" type="button">Enable PIN Lock</button>
          </div>
        `
        }
      </div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// EVENT BINDINGS
// ---------------------------------------------------------------------------

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    return true;
  } catch {
    return false;
  }
}

export function bindPrimeHubEvents(state: ManagerSnapshot, cb: PrimeHubCallbacks): void {
  const providerMap = new Map(state.providers.map((p) => [p.id, p]));

  // Category filter buttons
  document.querySelectorAll<HTMLElement>("[data-ph-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cat = btn.dataset.phCat as PrimeCategory | undefined;
      const scope = btn.dataset.phCatScope;
      if (!cat) return;
      if (scope === "home") activeHomeCategory = cat;
      else activeAccountsCategory = cat;
      cb.rerender();
    });
  });

  // Cycle category tag on an account card
  document.querySelectorAll<HTMLElement>("[data-ph-cycle-tag-provider]").forEach((btn) => {
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const pid = btn.dataset.phCycleTagProvider;
      const uuid = btn.dataset.phCycleTagUuid;
      if (!pid || !uuid) return;
      const next = cycleAccountCategory(pid, uuid);
      cb.showToast(`Category set to ${formatCategoryLabel(next)}`);
      cb.rerender();
    });
  });

  // Open account card
  document.querySelectorAll<HTMLElement>("[data-ph-open-provider]").forEach((el) => {
    el.addEventListener("click", () => {
      const pid = el.dataset.phOpenProvider;
      const uuid = el.dataset.phOpenUuid;
      if (!pid || !uuid) return;
      void cb.openAccount(pid, uuid);
    });
  });

  // Launch or quick-add AI preset
  document.querySelectorAll<HTMLElement>("[data-ph-launch-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.phLaunchPreset;
      const preset = PRIME_AI_PRESETS.find((p) => p.id === id);
      if (!preset) return;
      quickAddPickerOpen = false;
      void cb.quickLaunchPreset(preset);
    });
  });

  // Hub quick actions
  document.querySelectorAll<HTMLElement>("[data-ph-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.phAction;
      if (action === "toggle-quick-add") {
        quickAddPickerOpen = !quickAddPickerOpen;
        cb.rerender();
      } else if (action === "add-account") {
        cb.openAddAccountModal();
      } else if (action === "custom-site") {
        cb.openCustomSiteModal();
      } else if (action === "prompts") {
        cb.openPromptTemplatesModal();
      } else if (action === "theme") {
        cb.openAppearanceModal();
      } else if (action === "goto-accounts") {
        cb.openTab("accounts");
      } else if (action === "goto-broadcast") {
        cb.openTab("broadcast");
      } else if (action === "goto-compare") {
        cb.openTab("compare");
      } else if (action === "lock") {
        lockWorkspaceNow();
        cb.onLockStateChange();
        cb.rerender();
      } else if (action === "lock-settings") {
        openPrivacyLockModal();
        cb.onLockStateChange();
        cb.rerender();
      }
    });
  });

  // Copy text helper buttons
  document.querySelectorAll<HTMLElement>("[data-ph-copy-text]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const text = btn.dataset.phCopyText || "";
      if (!text) return;
      const ok = await copyToClipboard(text);
      cb.showToast(ok ? "Copied to clipboard" : "Copy failed");
    });
  });

  // Broadcast target toggles & select helpers
  document.querySelectorAll<HTMLElement>("[data-ph-broadcast-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.phBroadcastToggle;
      if (!key) return;
      if (broadcastSelectedKeys.has(key)) broadcastSelectedKeys.delete(key);
      else broadcastSelectedKeys.add(key);
      cb.rerender();
    });
  });

  document.querySelectorAll<HTMLElement>("[data-ph-broadcast-select]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.phBroadcastSelect;
      broadcastSelectedKeys.clear();
      if (mode === "all") {
        for (const a of state.accounts) broadcastSelectedKeys.add(accountTagKey(a.providerId, a.uuid));
      } else if (mode === "connected") {
        for (const a of state.accounts) {
          if (a.authState === "authenticated") broadcastSelectedKeys.add(accountTagKey(a.providerId, a.uuid));
        }
      }
      cb.rerender();
    });
  });

  document.querySelectorAll<HTMLElement>("[data-ph-broadcast-tpl]").forEach((btn) => {
    btn.addEventListener("click", () => {
      broadcastPrompt = btn.dataset.phBroadcastTpl || "";
      cb.rerender();
    });
  });

  document.querySelectorAll<HTMLElement>("[data-ph-broadcast-reuse]").forEach((btn) => {
    btn.addEventListener("click", () => {
      broadcastPrompt = btn.dataset.phBroadcastReuse || "";
      cb.rerender();
    });
  });

  document.querySelector<HTMLElement>("[data-ph-broadcast-clear-history]")?.addEventListener("click", () => {
    broadcastHistory = [];
    saveBroadcastHistory();
    cb.rerender();
  });

  const bcInput = document.querySelector<HTMLTextAreaElement>("#ph-broadcast-input");
  if (bcInput) {
    bcInput.addEventListener("input", () => {
      broadcastPrompt = bcInput.value;
      const sendBtn = document.querySelector<HTMLButtonElement>("#ph-broadcast-send-btn");
      if (sendBtn) {
        sendBtn.disabled = broadcastRunning || broadcastSelectedKeys.size === 0 || !broadcastPrompt.trim();
      }
    });
  }

  document.querySelector<HTMLButtonElement>("#ph-broadcast-send-btn")?.addEventListener("click", async () => {
    const prompt = broadcastPrompt.trim();
    if (!prompt || broadcastSelectedKeys.size === 0 || broadcastRunning) return;
    const targets = state.accounts.filter((a) => broadcastSelectedKeys.has(accountTagKey(a.providerId, a.uuid)));
    if (targets.length === 0) return;

    broadcastRunning = true;
    await copyToClipboard(prompt);

    broadcastResults = targets.map((acc) => {
      const prov = providerMap.get(acc.providerId);
      const native = cb.isNativeAccount(acc);
      return {
        key: accountTagKey(acc.providerId, acc.uuid),
        providerId: acc.providerId,
        uuid: acc.uuid,
        alias: acc.alias,
        providerName: prov?.shortName || prov?.name || acc.providerId,
        mode: native ? "native" : "web",
        status: native ? "sending" : "queued",
      };
    });

    broadcastHistory = [
      {
        id: `${Date.now()}`,
        prompt,
        createdAtMs: Date.now(),
        targetCount: targets.length,
        targetNames: targets.map((a) => a.alias),
      },
      ...broadcastHistory.filter((h) => h.prompt !== prompt),
    ].slice(0, 12);
    saveBroadcastHistory();
    cb.rerender();

    const nativeTargets = broadcastResults.filter((r) => r.mode === "native");
    await Promise.all(
      nativeTargets.map(async (item) => {
        const started = Date.now();
        try {
          const reply = await cb.sendNativeDirectPrompt(item.providerId, item.uuid, prompt);
          item.status = "sent";
          item.elapsedMs = Date.now() - started;
          item.replyPreview = reply ? reply.slice(0, 220) : "Delivered to native session.";
        } catch (err) {
          item.status = "error";
          item.errorText = err instanceof Error ? err.message : String(err);
        }
        cb.rerender();
      })
    );

    broadcastRunning = false;
    const webCount = broadcastResults.filter((r) => r.mode === "web").length;
    if (webCount > 0 && nativeTargets.length === 0) {
      cb.showToast(`Prompt copied! Tap Open on each of the ${webCount} accounts to paste.`);
    } else {
      cb.showToast(`Broadcast finished (${targets.length} accounts)`);
    }
    cb.rerender();
  });

  document.querySelectorAll<HTMLElement>("[data-ph-broadcast-open-provider]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const pid = btn.dataset.phBroadcastOpenProvider;
      const uuid = btn.dataset.phBroadcastOpenUuid;
      if (!pid || !uuid) return;
      if (broadcastPrompt.trim()) {
        await copyToClipboard(broadcastPrompt.trim());
      }
      const match = broadcastResults.find((r) => r.providerId === pid && r.uuid === uuid);
      if (match && match.mode === "web") {
        match.status = "opened";
      }
      void cb.openAccount(pid, uuid);
    });
  });

  // Compare bindings
  document.querySelectorAll<HTMLElement>("[data-ph-compare-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.phCompareToggle;
      if (!key) return;
      if (compareSelectedKeys.has(key)) {
        compareSelectedKeys.delete(key);
      } else {
        if (compareSelectedKeys.size >= 4) {
          cb.showToast("Select up to 4 accounts to compare");
          return;
        }
        compareSelectedKeys.add(key);
      }
      cb.rerender();
    });
  });

  document.querySelectorAll<HTMLElement>("[data-ph-compare-mob-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.phCompareMobTab;
      if (!key) return;
      compareMobileActiveKey = key;
      cb.rerender();
    });
  });

  const cmpInput = document.querySelector<HTMLTextAreaElement>("#ph-compare-input");
  if (cmpInput) {
    cmpInput.addEventListener("input", () => {
      comparePrompt = cmpInput.value;
      const runBtn = document.querySelector<HTMLButtonElement>("#ph-compare-run-btn");
      if (runBtn) {
        runBtn.disabled = compareRunning || compareSelectedKeys.size === 0 || !comparePrompt.trim();
      }
    });
  }

  document.querySelectorAll<HTMLTextAreaElement>("[data-ph-compare-paste]").forEach((ta) => {
    ta.addEventListener("input", () => {
      const key = ta.dataset.phComparePaste;
      const col = compareColumns.find((c) => c.key === key);
      if (col) {
        col.responseText = ta.value;
      }
    });
  });

  document.querySelector<HTMLButtonElement>("#ph-compare-run-btn")?.addEventListener("click", async () => {
    const prompt = comparePrompt.trim();
    if (!prompt || compareSelectedKeys.size === 0 || compareRunning) return;
    const targets = state.accounts.filter((a) => compareSelectedKeys.has(accountTagKey(a.providerId, a.uuid)));
    if (targets.length === 0) return;

    compareRunning = true;
    await copyToClipboard(prompt);

    compareColumns = targets.map((acc) => {
      const prov = providerMap.get(acc.providerId);
      const native = cb.isNativeAccount(acc);
      return {
        key: accountTagKey(acc.providerId, acc.uuid),
        providerId: acc.providerId,
        uuid: acc.uuid,
        alias: acc.alias,
        providerName: prov?.shortName || prov?.name || acc.providerId,
        mode: native ? "native" : "web",
        status: native ? "running" : "web_ready",
        responseText: "",
      };
    });
    compareMobileActiveKey = compareColumns[0]?.key ?? "";
    cb.rerender();

    await Promise.all(
      compareColumns
        .filter((c) => c.mode === "native")
        .map(async (col) => {
          const started = Date.now();
          try {
            const reply = await cb.sendNativeDirectPrompt(col.providerId, col.uuid, prompt);
            col.responseText = reply || "(Sent — open chat to view streaming reply)";
            col.elapsedMs = Date.now() - started;
            col.status = "done";
          } catch (err) {
            col.status = "error";
            col.errorText = err instanceof Error ? err.message : String(err);
          }
          cb.rerender();
        })
    );

    compareRunning = false;
    cb.rerender();
  });

  document.querySelector<HTMLButtonElement>("#ph-compare-save-note-btn")?.addEventListener("click", async () => {
    const sections = compareColumns
      .filter((c) => c.responseText.trim())
      .map((c) => `## ${c.alias} (${c.providerName})\n\n${c.responseText.trim()}`);
    if (sections.length === 0) return;
    const title = `Compare: ${comparePrompt.trim().slice(0, 48) || "AI Answers"}`;
    const body = `**Prompt:** ${comparePrompt.trim()}\n\n${sections.join("\n\n---\n\n")}`;
    await cb.saveNote(title, body);
    cb.showToast("Saved comparison to Notes");
  });

  // Privacy Lock keypad bindings
  document.querySelectorAll<HTMLElement>("[data-ph-pin-key]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const key = btn.dataset.phPinKey;
      if (!key) return;
      if (key === "back") {
        privacyPinEntry = privacyPinEntry.slice(0, -1);
        privacyPinError = "";
        cb.rerender();
        return;
      }
      if (pinLockoutRemainingMs() > 0) {
        privacyPinEntry = "";
        privacyPinError = pinLockoutMessage();
        cb.rerender();
        return;
      }
      if (privacyPinEntry.length >= 4) return;
      privacyPinEntry += key;
      privacyPinError = "";
      if (privacyPinEntry.length === 4) {
        const enteredPin = privacyPinEntry;
        const result = await verifyPin(enteredPin);
        if (result.ok) {
          recordPinSuccess();
          await migratePinRecordIfNeeded(enteredPin, result.needsMigration);
          privacyLocked = false;
          privacyPinEntry = "";
          privacyPinError = "";
          cb.onLockStateChange();
          cb.rerender();
          return;
        }
        privacyPinEntry = "";
        privacyPinError = recordPinFailure();
      }
      cb.rerender();
    });
  });

  // Privacy PIN modal bindings
  document.querySelectorAll<HTMLElement>("[data-ph-pin-modal-close]").forEach((el) => {
    el.addEventListener("click", (ev) => {
      if (ev.target !== ev.currentTarget && !el.classList.contains("ph-icon-btn") && !el.classList.contains("ph-btn")) {
        return;
      }
      privacyModalOpen = false;
      cb.onLockStateChange();
      cb.rerender();
    });
  });
  document.querySelector<HTMLElement>("[data-ph-modal-stop]")?.addEventListener("click", (ev) => {
    ev.stopPropagation();
  });

  const pinNewEl = document.querySelector<HTMLInputElement>("#ph-pin-new-input");
  pinNewEl?.addEventListener("input", () => {
    privacyDraftPin = pinNewEl.value.replace(/\D/g, "").slice(0, 4);
    pinNewEl.value = privacyDraftPin;
  });
  const pinConfirmEl = document.querySelector<HTMLInputElement>("#ph-pin-confirm-input");
  pinConfirmEl?.addEventListener("input", () => {
    privacyDraftConfirm = pinConfirmEl.value.replace(/\D/g, "").slice(0, 4);
    pinConfirmEl.value = privacyDraftConfirm;
  });
  const pinCurEl = document.querySelector<HTMLInputElement>("#ph-pin-cur-input");
  pinCurEl?.addEventListener("input", () => {
    privacyDraftPin = pinCurEl.value.replace(/\D/g, "").slice(0, 4);
    pinCurEl.value = privacyDraftPin;
  });

  document.querySelector<HTMLButtonElement>("#ph-pin-save-btn")?.addEventListener("click", async () => {
    if (privacyDraftPin.length !== 4) {
      privacyModalError = "Enter a 4-digit numeric PIN.";
      cb.rerender();
      return;
    }
    if (privacyDraftPin !== privacyDraftConfirm) {
      privacyModalError = "PINs do not match.";
      cb.rerender();
      return;
    }
    privacyPinHash = await createPinRecord(privacyDraftPin);
    recordPinSuccess();
    try {
      localStorage.setItem(PRIVACY_PIN_KEY, privacyPinHash);
    } catch {
      // ignore
    }
    privacyModalOpen = false;
    privacyDraftPin = "";
    privacyDraftConfirm = "";
    privacyModalError = "";
    cb.onLockStateChange();
    cb.showToast("PIN screen lock enabled. It does not encrypt your data.");
    cb.rerender();
  });

  document.querySelector<HTMLButtonElement>("#ph-pin-lock-now-btn")?.addEventListener("click", () => {
    privacyModalOpen = false;
    privacyLocked = true;
    privacyPinEntry = "";
    privacyPinError = "";
    cb.onLockStateChange();
    cb.rerender();
  });

  document.querySelector<HTMLButtonElement>("#ph-pin-remove-btn")?.addEventListener("click", async () => {
    if (privacyDraftPin.length !== 4) {
      privacyModalError = "Enter your current 4-digit PIN.";
      cb.rerender();
      return;
    }
    if (pinLockoutRemainingMs() > 0) {
      privacyModalError = pinLockoutMessage();
      cb.rerender();
      return;
    }
    const result = await verifyPin(privacyDraftPin);
    if (!result.ok) {
      privacyModalError = recordPinFailure();
      cb.rerender();
      return;
    }
    recordPinSuccess();
    privacyPinHash = "";
    privacyLocked = false;
    privacyModalOpen = false;
    privacyDraftPin = "";
    privacyModalError = "";
    try {
      localStorage.removeItem(PRIVACY_PIN_KEY);
      localStorage.removeItem(PRIVACY_PIN_ATTEMPTS_KEY);
    } catch {
      // ignore
    }
    cb.onLockStateChange();
    cb.showToast("PIN screen lock disabled");
    cb.rerender();
  });
}

export function getActiveAccountKeyMatch(a: AccountKey | null, b: AccountKey): boolean {
  return Boolean(a && a.providerId === b.providerId && a.uuid === b.uuid);
}
