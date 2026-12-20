import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import {
  Element,
  ElementSchema,
  Relationship,
  RelationshipFileSchema,
} from "../metamodel/schema.js";

export interface LoadedModel {
  elements: Element[];
  relationships: Relationship[];
  filesLoaded: number;
}

function walkYamlFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkYamlFiles(full));
    } else if (entry.isFile() && /\.(ya?ml)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results.sort();
}

export function loadModelFromDir(modelDir: string): LoadedModel {
  const resolvedDir = path.resolve(modelDir);
  const files = walkYamlFiles(resolvedDir);
  const elements: Element[] = [];
  const relationships: Relationship[] = [];

  for (const file of files) {
    const relPath = path.relative(resolvedDir, file).replace(/\\/g, "/");
    // Skip metamodel profile definitions
    if (relPath.startsWith("metamodel/")) continue;

    const raw = fs.readFileSync(file, "utf8");
    const parsed = YAML.parse(raw);
    if (!parsed || typeof parsed !== "object") continue;

    if (relPath.startsWith("relationships/") || "relationships" in parsed) {
      const validated = RelationshipFileSchema.parse(parsed);
      relationships.push(...validated.relationships);
    } else if (Array.isArray(parsed)) {
      for (const item of parsed) {
        elements.push(ElementSchema.parse(item));
      }
    } else {
      elements.push(ElementSchema.parse(parsed));
    }
  }

  return { elements, relationships, filesLoaded: files.length };
}
