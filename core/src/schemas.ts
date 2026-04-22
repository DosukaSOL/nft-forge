// JSON Schemas for all persisted/exported structures.
// Validated with Ajv. These are the single source of truth for shape;
// the TypeScript interfaces in `./types.ts` mirror them.

import Ajv, { type ValidateFunction } from 'ajv';

const ajv = new Ajv({
  allErrors: true,
  strict: true,
  removeAdditional: false,
  useDefaults: false
});

const traitRefSchema = {
  type: 'object',
  required: ['categoryId', 'variantId'],
  additionalProperties: false,
  properties: {
    categoryId: { type: 'string', minLength: 1 },
    variantId: { type: 'string', minLength: 1 }
  }
} as const;

const raritySchema = {
  type: 'object',
  required: ['label', 'weight'],
  additionalProperties: false,
  properties: {
    label: { type: 'string', minLength: 1, maxLength: 64 },
    weight: { type: 'number', exclusiveMinimum: 0, maximum: 1e9 }
  }
} as const;

const variantSchema = {
  type: 'object',
  required: ['id', 'name', 'rarity', 'assetPath', 'approved'],
  additionalProperties: false,
  properties: {
    id: { type: 'string', minLength: 1 },
    name: { type: 'string', minLength: 1, maxLength: 128 },
    rarity: raritySchema,
    assetPath: { type: 'string', minLength: 1, maxLength: 512 },
    sha256: { type: 'string', pattern: '^[0-9a-f]{64}$' },
    pHash: { type: 'string', pattern: '^[0-9a-f]+$' },
    approved: { type: 'boolean' }
  }
} as const;

const categorySchema = {
  type: 'object',
  required: ['id', 'name', 'zIndex', 'optional', 'variants'],
  additionalProperties: false,
  properties: {
    id: { type: 'string', minLength: 1 },
    name: { type: 'string', minLength: 1, maxLength: 64 },
    zIndex: { type: 'integer', minimum: 0, maximum: 1024 },
    optional: { type: 'boolean' },
    variants: { type: 'array', items: variantSchema, maxItems: 10000 }
  }
} as const;

const ruleSchema = {
  oneOf: [
    {
      type: 'object',
      required: ['kind', 'a', 'b'],
      additionalProperties: false,
      properties: {
        kind: { const: 'conflict' },
        a: traitRefSchema,
        b: traitRefSchema,
        reason: { type: 'string', maxLength: 512 }
      }
    },
    {
      type: 'object',
      required: ['kind', 'if', 'then'],
      additionalProperties: false,
      properties: {
        kind: { const: 'requires' },
        if: traitRefSchema,
        then: traitRefSchema,
        reason: { type: 'string', maxLength: 512 }
      }
    },
    {
      type: 'object',
      required: ['kind', 'target', 'max'],
      additionalProperties: false,
      properties: {
        kind: { const: 'maxUsage' },
        target: traitRefSchema,
        max: { type: 'integer', minimum: 0 }
      }
    }
  ]
} as const;

const namingSchema = {
  oneOf: [
    {
      type: 'object',
      required: ['kind', 'start'],
      additionalProperties: false,
      properties: {
        kind: { const: 'numeric' },
        start: { type: 'integer', minimum: 0 }
      }
    },
    {
      type: 'object',
      required: ['kind', 'start', 'width'],
      additionalProperties: false,
      properties: {
        kind: { const: 'zero-padded' },
        start: { type: 'integer', minimum: 0 },
        width: { type: 'integer', minimum: 1, maximum: 12 }
      }
    },
    {
      type: 'object',
      required: ['kind', 'template'],
      additionalProperties: false,
      properties: {
        kind: { const: 'template' },
        template: { type: 'string', minLength: 1, maxLength: 128 }
      }
    }
  ]
} as const;

export const projectConfigSchema = {
  $id: 'nft-forge://project-config',
  type: 'object',
  required: [
    'schemaVersion', 'id', 'name', 'symbol', 'descriptionTemplate',
    'supply', 'canvas', 'output', 'categories', 'rules', 'seed',
    'createdAt', 'updatedAt'
  ],
  additionalProperties: false,
  properties: {
    schemaVersion: { const: 1 },
    id: { type: 'string', pattern: '^[0-9a-f-]{8,}$' },
    name: { type: 'string', minLength: 1, maxLength: 128 },
    symbol: { type: 'string', minLength: 1, maxLength: 16, pattern: '^[A-Za-z0-9_]+$' },
    descriptionTemplate: { type: 'string', maxLength: 2048 },
    supply: { type: 'integer', minimum: 1, maximum: 100000 },
    canvas: {
      type: 'object',
      required: ['width', 'height'],
      additionalProperties: false,
      properties: {
        width: { type: 'integer', minimum: 16, maximum: 8192 },
        height: { type: 'integer', minimum: 16, maximum: 8192 }
      }
    },
    output: {
      type: 'object',
      required: ['format', 'quality', 'naming'],
      additionalProperties: false,
      properties: {
        format: { enum: ['png', 'jpeg', 'webp'] },
        quality: { type: 'integer', minimum: 1, maximum: 100 },
        naming: namingSchema
      }
    },
    externalUrlTemplate: { type: 'string', maxLength: 1024 },
    categories: { type: 'array', items: categorySchema, minItems: 0, maxItems: 64 },
    rules: { type: 'array', items: ruleSchema, maxItems: 4096 },
    seed: { type: 'string', minLength: 1, maxLength: 256 },
    createdAt: { type: 'string', minLength: 1 },
    updatedAt: { type: 'string', minLength: 1 }
  }
} as const;

export const exportManifestSchema = {
  $id: 'nft-forge://export-manifest',
  type: 'object',
  required: [
    'schemaVersion', 'generatedBy', 'generatedAt', 'projectId',
    'collectionName', 'symbol', 'canvas', 'layers', 'rules'
  ],
  additionalProperties: false,
  properties: {
    schemaVersion: { const: 1 },
    generatedBy: { const: 'nft-forge' },
    generatedAt: { type: 'string' },
    projectId: { type: 'string' },
    collectionName: { type: 'string' },
    symbol: { type: 'string' },
    canvas: {
      type: 'object',
      required: ['width', 'height'],
      additionalProperties: false,
      properties: {
        width: { type: 'integer' },
        height: { type: 'integer' }
      }
    },
    layers: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'zIndex', 'optional', 'variants'],
        additionalProperties: false,
        properties: {
          name: { type: 'string' },
          zIndex: { type: 'integer' },
          optional: { type: 'boolean' },
          variants: {
            type: 'array',
            items: {
              type: 'object',
              required: ['name', 'rarity', 'file'],
              additionalProperties: false,
              properties: {
                name: { type: 'string' },
                rarity: raritySchema,
                file: { type: 'string' },
                sha256: { type: 'string' }
              }
            }
          }
        }
      }
    },
    rules: { type: 'array', items: ruleSchema }
  }
} as const;

export const tokenMetadataSchema = {
  $id: 'nft-forge://token-metadata',
  type: 'object',
  required: ['name', 'description', 'image', 'attributes'],
  additionalProperties: true,
  properties: {
    name: { type: 'string', minLength: 1 },
    description: { type: 'string' },
    image: { type: 'string', minLength: 1 },
    external_url: { type: 'string' },
    attributes: {
      type: 'array',
      items: {
        type: 'object',
        required: ['trait_type', 'value'],
        additionalProperties: false,
        properties: {
          trait_type: { type: 'string' },
          value: { type: 'string' }
        }
      }
    },
    forge: {
      type: 'object',
      additionalProperties: false,
      properties: {
        projectId: { type: 'string' },
        seed: { type: 'string' },
        dnaHash: { type: 'string' }
      }
    }
  }
} as const;

const validators = new Map<string, ValidateFunction>();

function getValidator(schema: object, key: string): ValidateFunction {
  let v = validators.get(key);
  if (!v) {
    v = ajv.compile(schema);
    validators.set(key, v);
  }
  return v;
}

export class SchemaValidationError extends Error {
  constructor(public schemaId: string, public errors: unknown) {
    super(`Schema validation failed for ${schemaId}: ${JSON.stringify(errors)}`);
    this.name = 'SchemaValidationError';
  }
}

export function validateProjectConfig(value: unknown): asserts value is import('./types.js').ProjectConfig {
  const v = getValidator(projectConfigSchema, 'project');
  if (!v(value)) throw new SchemaValidationError('project-config', v.errors);
}

export function validateExportManifest(value: unknown): asserts value is import('./types.js').ExportManifest {
  const v = getValidator(exportManifestSchema, 'manifest');
  if (!v(value)) throw new SchemaValidationError('export-manifest', v.errors);
}

export function validateTokenMetadata(value: unknown): asserts value is import('./types.js').TokenMetadata {
  const v = getValidator(tokenMetadataSchema, 'metadata');
  if (!v(value)) throw new SchemaValidationError('token-metadata', v.errors);
}
