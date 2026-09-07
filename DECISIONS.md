# VTT Serverless - Decision Log

This document tracks all judgment calls made during implementation that are not explicitly specified in the architecture spec.

## Decisions

### §0 Project Setup - Package Manager Choice
- **Spec Reference**: §0
- **Decision**: Using pnpm as specified, with a single-package workspace for simplicity in M1.
- **Rationale**: The spec requires pnpm workspace; we use a minimal workspace config since all code is in one package initially.
- **Date**: 2024-01-XX

### §0 Project Setup - Vite Config Format
- **Spec Reference**: §0, §15
- **Decision**: Using vite.config.ts (TypeScript) instead of vite.config.js.
- **Rationale**: Consistent with TypeScript strict mode requirement; better type safety for build configuration.
- **Date**: 2024-01-XX

### §0 Project Setup - TypeScript Strictness
- **Spec Reference**: §0, §9 Quality Bar
- **Decision**: Enabled all strict flags including `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess`.
- **Rationale**: Spec requires "TypeScript strict mode, no `any` outside adapter boundaries"; these additional flags enforce stricter type safety.
- **Date**: 2024-01-XX

### §18 Source Layout - Barrel Files
- **Spec Reference**: §18
- **Decision**: Created index.ts barrel files in each source directory with empty exports initially.
- **Rationale**: Provides stable import paths as modules are added; follows spec's "index.ts barrel each" requirement.
- **Date**: 2024-01-XX

---

*Note: This file should be updated whenever a decision is made that is not explicitly covered by the spec but is necessary for implementation.*
