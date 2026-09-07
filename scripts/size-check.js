#!/usr/bin/env node

/**
 * VTT Serverless - Size Check Script
 * 
 * Prints gzip and raw size of dist/index.html
 * Fails if raw size > 6 MB (per §15)
 */

import { readFileSync } from "fs";
import { gzipSync } from "zlib";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const distPath = join(__dirname, "..", "dist", "index.html");

const MAX_RAW_SIZE = 6 * 1024 * 1024; // 6 MB

try {
  const content = readFileSync(distPath);
  const rawSize = content.length;
  const gzipSize = gzipSync(content).length;
  
  const formatSize = (bytes) => {
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }
    if (bytes >= 1024) {
      return `${(bytes / 1024).toFixed(2)} KB`;
    }
    return `${bytes} B`;
  };
  
  console.log("=== VTT Serverless - Build Size Report ===");
  console.log(`Raw size:   ${formatSize(rawSize)}`);
  console.log(`Gzip size:  ${formatSize(gzipSize)}`);
  console.log(`Ratio:      ${(gzipSize / rawSize * 100).toFixed(1)}%`);
  console.log(`Max allowed: ${formatSize(MAX_RAW_SIZE)}`);
  
  if (rawSize > MAX_RAW_SIZE) {
    console.error("\n❌ ERROR: Raw size exceeds 6 MB limit!");
    process.exit(1);
  }
  
  console.log("\n✅ Size check passed!");
  process.exit(0);
} catch (error) {
  if (error.code === "ENOENT") {
    console.error("Error: dist/index.html not found. Run 'pnpm build' first.");
  } else {
    console.error("Error:", error.message);
  }
  process.exit(1);
}
