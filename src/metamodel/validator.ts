import {
  ArchiMateElementType,
  ArchiMateRelationshipType,
  DEFAULT_AUTO_MERGE_CONFIDENCE_THRESHOLD,
  Element,
  Relationship,
} from "./schema.js";

export interface ValidationIssue {
  severity: "error" | "warning";
  code: string;
  entityId: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  needsHumanReview: Array<{
    entityId: string;
    confidence: number;
    source: string;
    reason: string;
  }>;
}

/**
 * Allowed ArchiMate 4 Minimal Core relationship matrix (source -> target).
 * Keeps the metamodel clean and enforces ArchiMate 4 + 1-2-3 rules.
 */
const ALLOWED_RELATIONSHIPS: Record<
  ArchiMateRelationshipType,
  Array<[ArchiMateElementType | "*", ArchiMateElementType | "*"]>
> = {
  Composition: [
    ["Capability", "Capability"],
    ["ApplicationPlatform", "ApplicationComponent"],
    ["ApplicationPlatform", "Service"],
    ["TechnologyPlatform", "Node"],
    ["TechnologyPlatform", "SystemSoftware"],
    ["ApplicationComponent", "ApplicationComponent"],
    ["ApplicationComponent", "Interface"],
    ["Node", "Node"],
    ["Node", "SystemSoftware"],
    ["DataObject", "DataObject"],
    ["Service", "Service"],
    ["Role", "Role"],
    ["Role", "Interface"],
    ["Process", "Process"],
  ],
  Realization: [
    ["ApplicationComponent", "Capability"],
    ["ApplicationComponent", "Service"],
    ["ApplicationPlatform", "Capability"],
    ["Process", "Service"],
    ["Process", "Capability"],
    ["Capability", "Service"],
    ["Node", "Service"],
    ["SystemSoftware", "Service"],
    ["DataObject", "DataObject"],
  ],
  Serving: [
    ["Node", "ApplicationComponent"],
    ["Node", "Node"],
    ["SystemSoftware", "ApplicationComponent"],
    ["SystemSoftware", "Node"],
    ["TechnologyPlatform", "ApplicationPlatform"],
    ["TechnologyPlatform", "ApplicationComponent"],
    ["Service", "ApplicationComponent"],
    ["Service", "Process"],
    ["Service", "Capability"],
    ["Service", "Node"],
    ["Service", "Role"],
    ["Service", "Service"],
    ["Interface", "ApplicationComponent"],
    ["Interface", "Role"],
    ["Interface", "Process"],
    ["ApplicationComponent", "ApplicationComponent"],
    ["ApplicationComponent", "Process"],
    ["ApplicationComponent", "Capability"],
  ],
  Flow: [
    ["ApplicationComponent", "ApplicationComponent"],
    ["ApplicationPlatform", "ApplicationPlatform"],
    ["Process", "Process"],
    ["Capability", "Capability"],
    ["Node", "Node"],
  ],
  Access: [
    ["ApplicationComponent", "DataObject"],
    ["Process", "DataObject"],
    ["Capability", "DataObject"],
    ["Service", "DataObject"],
  ],
  Assignment: [
    ["Role", "ApplicationPlatform"],
    ["Role", "TechnologyPlatform"],
    ["Role", "ApplicationComponent"],
    ["Role", "Node"],
    ["Role", "Process"],
    ["Role", "Capability"],
    ["Role", "Service"],
    ["Role", "Role"],
    ["Role", "Interface"],
    ["Interface", "Service"],
    ["Node", "SystemSoftware"],
  ],
  Association: [
    ["Node", "Location"],
    ["Node", "Node"],
    ["TechnologyPlatform", "Location"],
    ["*", "Plateau"],
    ["Plateau", "*"],
    ["*", "DataObject"],
  ],
};

function isRelationshipAllowed(
  relType: ArchiMateRelationshipType,
  sourceType: ArchiMateElementType,
  targetType: ArchiMateElementType
): boolean {
  const rules = ALLOWED_RELATIONSHIPS[relType] ?? [];
  return rules.some(
    ([src, tgt]) =>
      (src === "*" || src === sourceType) && (tgt === "*" || tgt === targetType)
  );
}

export function validateRepository(
  elements: Element[],
  relationships: Relationship[],
  confidenceThreshold = DEFAULT_AUTO_MERGE_CONFIDENCE_THRESHOLD
): ValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const needsHumanReview: ValidationResult["needsHumanReview"] = [];

  const elementMap = new Map<string, Element>();

  // 1. Duplicate ID checks & confidence checks
  for (const el of elements) {
    if (elementMap.has(el.id)) {
      errors.push({
        severity: "error",
        code: "DUPLICATE_ELEMENT_ID",
        entityId: el.id,
        message: `Duplicate element ID "${el.id}".`,
      });
    } else {
      elementMap.set(el.id, el);
    }

    if (el.provenance.confidence < confidenceThreshold) {
      needsHumanReview.push({
        entityId: el.id,
        confidence: el.provenance.confidence,
        source: el.provenance.source_system,
        reason: `Element confidence (${el.provenance.confidence}) is below auto-merge threshold (${confidenceThreshold}).`,
      });
    }
  }

  // 2. Structural & single-parent Platform rules
  for (const el of elements) {
    if (el.parent_platform) {
      const platform = elementMap.get(el.parent_platform);
      if (!platform) {
        errors.push({
          severity: "error",
          code: "MISSING_PARENT_PLATFORM",
          entityId: el.id,
          message: `Parent platform "${el.parent_platform}" does not exist.`,
        });
      } else if (
        el.archimate_type === "ApplicationComponent" &&
        platform.archimate_type !== "ApplicationPlatform"
      ) {
        errors.push({
          severity: "error",
          code: "INVALID_PLATFORM_TYPE",
          entityId: el.id,
          message: `ApplicationComponent "${el.id}" must reference an ApplicationPlatform, got "${platform.archimate_type}".`,
        });
      } else if (
        (el.archimate_type === "Node" || el.archimate_type === "SystemSoftware") &&
        platform.archimate_type !== "TechnologyPlatform"
      ) {
        errors.push({
          severity: "error",
          code: "INVALID_PLATFORM_TYPE",
          entityId: el.id,
          message: `${el.archimate_type} "${el.id}" must reference a TechnologyPlatform, got "${platform.archimate_type}".`,
        });
      }
    } else if (el.archimate_type === "ApplicationComponent") {
      warnings.push({
        severity: "warning",
        code: "UNASSIGNED_PLATFORM",
        entityId: el.id,
        message: `Application "${el.name}" is not assigned to an Application Platform.`,
      });
    }

    if (el.parent_id) {
      if (el.parent_id === el.id) {
        errors.push({
          severity: "error",
          code: "SELF_PARENT",
          entityId: el.id,
          message: `Element "${el.id}" cannot be its own parent.`,
        });
      } else if (!elementMap.has(el.parent_id)) {
        errors.push({
          severity: "error",
          code: "MISSING_PARENT_ID",
          entityId: el.id,
          message: `Parent element "${el.parent_id}" does not exist.`,
        });
      }
    }

    if (el.owner) {
      const ownerEl = elementMap.get(el.owner);
      if (!ownerEl) {
        errors.push({
          severity: "error",
          code: "MISSING_OWNER",
          entityId: el.id,
          message: `Owner role "${el.owner}" does not exist.`,
        });
      } else if (ownerEl.archimate_type !== "Role") {
        errors.push({
          severity: "error",
          code: "INVALID_OWNER_TYPE",
          entityId: el.id,
          message: `Owner "${el.owner}" must be a Role, got "${ownerEl.archimate_type}".`,
        });
      }
    }
  }

  // 3. Relationship validation
  const relIds = new Set<string>();
  for (const rel of relationships) {
    if (relIds.has(rel.id)) {
      errors.push({
        severity: "error",
        code: "DUPLICATE_RELATIONSHIP_ID",
        entityId: rel.id,
        message: `Duplicate relationship ID "${rel.id}".`,
      });
    }
    relIds.add(rel.id);

    const src = elementMap.get(rel.source_id);
    const tgt = elementMap.get(rel.target_id);

    if (!src) {
      errors.push({
        severity: "error",
        code: "MISSING_SOURCE",
        entityId: rel.id,
        message: `Relationship "${rel.id}" references missing source_id "${rel.source_id}".`,
      });
    }
    if (!tgt) {
      errors.push({
        severity: "error",
        code: "MISSING_TARGET",
        entityId: rel.id,
        message: `Relationship "${rel.id}" references missing target_id "${rel.target_id}".`,
      });
    }

    if (src && tgt) {
      // ArchiMate 1-2-3 rule: Never use rigid Composition between a Node and a Location
      if (
        rel.archimate_type === "Composition" &&
        (src.archimate_type === "Location" || tgt.archimate_type === "Location")
      ) {
        errors.push({
          severity: "error",
          code: "INVALID_LOCATION_COMPOSITION",
          entityId: rel.id,
          message: `Use Association (not Composition) to link "${src.id}" with Location "${tgt.id}".`,
        });
      } else if (
        !isRelationshipAllowed(
          rel.archimate_type,
          src.archimate_type,
          tgt.archimate_type
        )
      ) {
        errors.push({
          severity: "error",
          code: "INVALID_ARCHIMATE_RELATIONSHIP",
          entityId: rel.id,
          message: `Relationship "${rel.archimate_type}" is not allowed from ${src.archimate_type} ("${src.id}") to ${tgt.archimate_type} ("${tgt.id}").`,
        });
      }
    }

    if (rel.provenance.confidence < confidenceThreshold) {
      needsHumanReview.push({
        entityId: rel.id,
        confidence: rel.provenance.confidence,
        source: rel.provenance.source_system,
        reason: `Relationship confidence (${rel.provenance.confidence}) is below auto-merge threshold (${confidenceThreshold}).`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    needsHumanReview,
  };
}
