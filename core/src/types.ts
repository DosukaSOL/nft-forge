// Core type definitions for NFT Forge.
// All persisted data structures live here. Anything that crosses the
// boundary to disk, the UI, or an export must use one of these types
// and pass through the matching JSON Schema in `./schemas.ts`.

/** ISO-8601 timestamp string. */
export type ISODateString = string;

/** Hex string, no `0x` prefix. */
export type HexString = string;

/** Output image format. PNG is required for layers (transparency). */
export type ImageFormat = 'png' | 'jpeg' | 'webp';

/** Naming strategy for the rendered tokens (mode B). */
export type NamingStrategy =
  | { kind: 'numeric'; start: number }
  | { kind: 'zero-padded'; start: number; width: number }
  | { kind: 'template'; template: string }; // e.g. "MyNFT #{n}"

/** Project-level settings. */
export interface ProjectConfig {
  /** Schema version of this project file. */
  schemaVersion: 1;
  /** Stable id (uuid v4 string) used for cache + manifest hashes. */
  id: string;
  /** Display name of the collection (also used as export folder name). */
  name: string;
  /** Short symbol, e.g. "MYNFT". */
  symbol: string;
  /** Description template. `{n}` is replaced with the token number. */
  descriptionTemplate: string;
  /** Total intended supply. Local renderer uses this; LMNFT export uses it for validation only. */
  supply: number;
  /** Square canvas only (LaunchMyNFT requirement). */
  canvas: { width: number; height: number };
  /** Rendering / output settings (used by local mode). */
  output: {
    format: ImageFormat;
    /** Quality for jpeg/webp (1..100). Ignored for png. */
    quality: number;
    naming: NamingStrategy;
  };
  /** Optional external URL pattern for metadata, `{n}` replaced. */
  externalUrlTemplate?: string;
  /** Layer categories in z-order (index 0 = bottom). */
  categories: LayerCategory[];
  /** Global rules between traits. */
  rules: TraitRule[];
  /** Deterministic RNG seed. Same seed + same project = identical output. */
  seed: string;
  /** When the project was created. */
  createdAt: ISODateString;
  /** Last time it was modified. */
  updatedAt: ISODateString;
}

/** A trait category, e.g. "Background", "Hat". */
export interface LayerCategory {
  id: string;
  /** Human-readable, also used as the folder name in LMNFT export. Sanitized at write time. */
  name: string;
  /** Z-order within the project (lower = drawn first). */
  zIndex: number;
  /** If true, the renderer is allowed to skip this category entirely (None variant). */
  optional: boolean;
  /** Variants in this category. */
  variants: TraitVariant[];
}

/** A single trait variant. */
export interface TraitVariant {
  id: string;
  /** Display name, also used as the file name (sanitized). */
  name: string;
  /** Rarity tier label — also used as the LMNFT subfolder name. */
  rarity: RarityTier;
  /** Relative path inside the project assets root. POSIX-style. */
  assetPath: string;
  /** SHA-256 of the asset file (set by the importer/normalizer). */
  sha256?: HexString;
  /** Perceptual hash for duplicate detection (set by validator). */
  pHash?: HexString;
  /** Whether the variant has been approved by the user in the UI. */
  approved: boolean;
}

/** Rarity tier — folder name + weight. */
export interface RarityTier {
  /** Display label, e.g. "Common", "Rare". Used as folder name in LMNFT. */
  label: string;
  /** Positive number, relative weight within its category. */
  weight: number;
}

/** A rule between traits. All matching rules apply during DNA generation. */
export type TraitRule =
  | TraitConflictRule
  | TraitRequiresRule
  | TraitMaxUsageRule;

export interface TraitConflictRule {
  kind: 'conflict';
  /** category-id + variant-id, or category-id + '*' for any variant. */
  a: TraitRef;
  b: TraitRef;
  reason?: string;
}

export interface TraitRequiresRule {
  kind: 'requires';
  /** When `if` is selected ... */
  if: TraitRef;
  /** ... `then` must also be selected. */
  then: TraitRef;
  reason?: string;
}

export interface TraitMaxUsageRule {
  kind: 'maxUsage';
  target: TraitRef;
  /** Max number of tokens (in mode B) that can use this variant. */
  max: number;
}

export interface TraitRef {
  categoryId: string;
  /** Variant id, or '*' to match any variant in the category. */
  variantId: string | '*';
}

/** A single token's selected traits, after rules + RNG. */
export interface TokenDNA {
  /** Token index (1-based). */
  index: number;
  /** Selected variants in z-order (one per non-optional category, optional categories may be absent). */
  picks: Array<{ categoryId: string; variantId: string }>;
  /** SHA-256 of the canonical pick string — uniqueness key. */
  hash: HexString;
}

/** ERC-721 / Metaplex compatible token metadata. */
export interface TokenMetadata {
  name: string;
  description: string;
  image: string; // relative path or ipfs:// URI (filled at deploy time)
  external_url?: string;
  attributes: Array<{ trait_type: string; value: string }>;
  /** Non-standard but harmless: includes the project + seed for traceability. */
  forge?: { projectId: string; seed: string; dnaHash: HexString };
}

/** Manifest written next to a LaunchMyNFT export. */
export interface ExportManifest {
  schemaVersion: 1;
  generatedBy: 'nft-forge';
  generatedAt: ISODateString;
  projectId: string;
  collectionName: string;
  symbol: string;
  canvas: { width: number; height: number };
  /** Layer categories in z-order. */
  layers: Array<{
    name: string;
    zIndex: number;
    optional: boolean;
    variants: Array<{
      name: string;
      rarity: { label: string; weight: number };
      file: string; // POSIX relative path
      sha256?: HexString;
    }>;
  }>;
  rules: TraitRule[];
}

export interface GenerationSettings {
  /** Concurrency for AI requests. */
  concurrency: number;
  /** Per-request timeout (ms). */
  timeoutMs: number;
  /** Retry attempts on transient errors. */
  retries: number;
  /** Image model to use. */
  imageModel: string;
  /** Text model used for prompt scaffolding. */
  textModel: string;
}

/** Background job record. */
export type JobKind =
  | 'ai-generate-trait'
  | 'normalize-asset'
  | 'render-token'
  | 'export-launchmynft'
  | 'export-local';

export type JobStatus = 'queued' | 'running' | 'done' | 'error' | 'cancelled';

export interface JobState {
  id: string;
  kind: JobKind;
  status: JobStatus;
  progress: number; // 0..1
  attempts: number;
  createdAt: ISODateString;
  updatedAt: ISODateString;
  /** Job-specific input — opaque to the queue. */
  input: Record<string, unknown>;
  /** Job-specific output — present when status === 'done'. */
  output?: Record<string, unknown>;
  /** Last error message if status === 'error'. */
  error?: string;
}
