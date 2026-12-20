import path from "node:path";
import { DEFAULT_AUTO_MERGE_CONFIDENCE_THRESHOLD } from "../metamodel/schema.js";
import { validateRepository } from "../metamodel/validator.js";
import { loadModelFromDir } from "../store/loader.js";

const modelDir = process.argv[2] ?? path.resolve(process.cwd(), "model");
const threshold = Number(
  process.env.EA_CONFIDENCE_THRESHOLD ?? DEFAULT_AUTO_MERGE_CONFIDENCE_THRESHOLD
);

try {
  const loaded = loadModelFromDir(modelDir);
  const result = validateRepository(loaded.elements, loaded.relationships, threshold);

  console.log(
    `Loaded ${loaded.elements.length} elements and ${loaded.relationships.length} relationships from ${modelDir}`
  );

  if (result.warnings.length > 0) {
    console.log(`\nWarnings (${result.warnings.length}):`);
    for (const w of result.warnings) {
      console.log(`  [WARN] ${w.code} (${w.entityId}): ${w.message}`);
    }
  }

  if (result.needsHumanReview.length > 0) {
    console.log(
      `\nConfidence Gate — Human Review Required (${result.needsHumanReview.length}):`
    );
    for (const item of result.needsHumanReview) {
      console.log(`  [REVIEW] ${item.entityId} (${item.source}): ${item.reason}`);
    }
  } else {
    console.log(
      `\nConfidence Gate: All entities meet auto-merge threshold (>= ${threshold}).`
    );
  }

  if (!result.valid) {
    console.error(`\nValidation FAILED with ${result.errors.length} error(s):`);
    for (const e of result.errors) {
      console.error(`  [ERROR] ${e.code} (${e.entityId}): ${e.message}`);
    }
    process.exit(1);
  }

  console.log("\nArchiMate 4 repository validation PASSED.");
} catch (err) {
  console.error("Failed to parse or validate repository:", err);
  process.exit(1);
}
