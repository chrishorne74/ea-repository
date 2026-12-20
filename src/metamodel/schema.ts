import { z } from "zod";

/**
 * Canonical ArchiMate 4 Minimal Core (1-2-3 Evolution)
 * Every canonical type maps to a plain-language display label so everyday users
 * never need to know ArchiMate.
 */
export const ArchiMateElementTypeSchema = z.enum([
  "Capability",
  "ApplicationPlatform", // ArchiMate 4 Grouping <<Application Platform>>
  "TechnologyPlatform",  // ArchiMate 4 Grouping <<Technology Platform>>
  "ApplicationComponent",
  "DataObject",
  "Node",
  "SystemSoftware",
  "Service",
  "Process",
  "Interface",
  "Role",
  "Location",
  "Plateau",
]);

export type ArchiMateElementType = z.infer<typeof ArchiMateElementTypeSchema>;

export const ArchiMateRelationshipTypeSchema = z.enum([
  "Composition",
  "Realization",
  "Serving",
  "Flow",
  "Access",
  "Assignment",
  "Association",
]);

export type ArchiMateRelationshipType = z.infer<typeof ArchiMateRelationshipTypeSchema>;

export interface ElementDisplayMeta {
  plainLabel: string;
  archimateElement: string;
  stereotype?: string;
  domain: "Strategy" | "Common" | "Application" | "Technology" | "Implementation";
  colourHint: string;
}

export const ELEMENT_DISPLAY_MAP: Record<ArchiMateElementType, ElementDisplayMeta> = {
  Capability: {
    plainLabel: "Business Capability",
    archimateElement: "Capability",
    domain: "Strategy",
    colourHint: "#F5DEAA",
  },
  ApplicationPlatform: {
    plainLabel: "Application Platform",
    archimateElement: "Grouping",
    stereotype: "Application Platform",
    domain: "Common",
    colourHint: "#B5FFFF",
  },
  TechnologyPlatform: {
    plainLabel: "Technology Platform",
    archimateElement: "Grouping",
    stereotype: "Technology Platform",
    domain: "Common",
    colourHint: "#C9E7B7",
  },
  ApplicationComponent: {
    plainLabel: "Application / System",
    archimateElement: "ApplicationComponent",
    domain: "Application",
    colourHint: "#B5FFFF",
  },
  DataObject: {
    plainLabel: "Data Entity",
    archimateElement: "DataObject",
    domain: "Application",
    colourHint: "#B5FFFF",
  },
  Node: {
    plainLabel: "Infrastructure / Host",
    archimateElement: "Node",
    domain: "Technology",
    colourHint: "#C9E7B7",
  },
  SystemSoftware: {
    plainLabel: "Runtime / Software",
    archimateElement: "SystemSoftware",
    domain: "Technology",
    colourHint: "#C9E7B7",
  },
  Service: {
    plainLabel: "Service",
    archimateElement: "Service",
    domain: "Common",
    colourHint: "#FFFFB5",
  },
  Process: {
    plainLabel: "Process",
    archimateElement: "Process",
    domain: "Common",
    colourHint: "#FFFFB5",
  },
  Interface: {
    plainLabel: "API / Endpoint",
    archimateElement: "Interface",
    domain: "Common",
    colourHint: "#B5FFFF",
  },
  Role: {
    plainLabel: "Owner / Team / Agent",
    archimateElement: "Role",
    domain: "Common",
    colourHint: "#FFFFB5",
  },
  Location: {
    plainLabel: "Location / Region",
    archimateElement: "Location",
    domain: "Common",
    colourHint: "#F6D5E0",
  },
  Plateau: {
    plainLabel: "Target State / Scenario",
    archimateElement: "Plateau",
    domain: "Implementation",
    colourHint: "#FFE0E0",
  },
};

export const RELATIONSHIP_DISPLAY_MAP: Record<
  ArchiMateRelationshipType,
  { plainLabel: string; reverseLabel: string }
> = {
  Composition: { plainLabel: "Contains", reverseLabel: "Part of" },
  Realization: { plainLabel: "Supports / Delivers", reverseLabel: "Delivered by" },
  Serving: { plainLabel: "Hosts / Serves", reverseLabel: "Runs on / Uses" },
  Flow: { plainLabel: "Integrates with", reverseLabel: "Receives from" },
  Access: { plainLabel: "Reads / Writes", reverseLabel: "Accessed by" },
  Assignment: { plainLabel: "Owns", reverseLabel: "Owned by" },
  Association: { plainLabel: "Located in / Associated with", reverseLabel: "Associated with" },
};

export const ProvenanceSchema = z.object({
  source_system: z.enum([
    "manual",
    "servicenow",
    "confluence",
    "drawio",
    "gliffy",
    "mermaid",
    "ai-agent",
  ]),
  source_url: z.string().url().optional(),
  last_updated_by: z.string().min(1),
  confidence: z.number().min(0).max(1),
  last_verified_at: z.string().datetime().optional(),
});

export const ExternalIdsSchema = z
  .object({
    servicenow_sys_id: z.string().optional(),
    servicenow_table: z.string().optional(),
    servicenow_url: z.string().url().optional(),
    confluence_pages: z.array(z.string().url()).optional(),
    aliases: z.array(z.string()).optional(),
  })
  .optional();

export const HostingTypeSchema = z.enum([
  "saas",
  "paas",
  "iaas",
  "on_prem",
  "hybrid",
]);
export type HostingType = z.infer<typeof HostingTypeSchema>;

export const ApplicationTierSchema = z.enum([
  "tier_1_critical",
  "tier_2_important",
  "tier_3_standard",
  "tier_4_low",
]);
export type ApplicationTier = z.infer<typeof ApplicationTierSchema>;

export const DataClassificationSchema = z.enum([
  "public",
  "internal",
  "confidential",
  "restricted",
]);
export type DataClassification = z.infer<typeof DataClassificationSchema>;

export const TimeDispositionSchema = z.enum([
  "tolerate",
  "invest",
  "migrate",
  "eliminate",
]);
export type TimeDisposition = z.infer<typeof TimeDispositionSchema>;

export const AnnualCostBandSchema = z.enum([
  "under_50k",
  "50k_250k",
  "250k_1m",
  "over_1m",
]);
export type AnnualCostBand = z.infer<typeof AnnualCostBandSchema>;

export const ElementSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-_]{1,80}$/, "ID must be kebab-case alphanumeric"),
  name: z.string().min(1),
  description: z.string().optional(),
  archimate_type: ArchiMateElementTypeSchema,
  granularity: z.enum(["platform", "system", "module", "service", "cluster", "runtime", "site"]).optional(),
  domain_hint: z.enum(["business", "application", "technology"]).optional(),
  parent_platform: z.string().optional(), // Strict 0..1 single-parent platform ID
  parent_id: z.string().optional(),       // Optional recursive drill-down parent (e.g., Capability -> Sub-Capability)
  owner: z.string().optional(),           // Role ID
  lifecycle: z.enum(["planned", "production", "deprecated", "retired"]).default("production"),
  change_status: z.enum(["unchanged", "new", "change", "remove"]).default("unchanged"),
  hosting_type: HostingTypeSchema.optional(),
  application_tier: ApplicationTierSchema.optional(),
  data_classification: DataClassificationSchema.optional(),
  time_disposition: TimeDispositionSchema.optional(),
  functional_fit: z.number().int().min(1).max(4).optional(),
  technical_fit: z.number().int().min(1).max(4).optional(),
  vendor: z.string().optional(),
  annual_cost_band: AnnualCostBandSchema.optional(),
  contract_renewal_date: z.string().optional(),
  eol_date: z.string().optional(),
  external_ids: ExternalIdsSchema,
  attributes: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  provenance: ProvenanceSchema,
});

export type Element = z.infer<typeof ElementSchema>;

export const RelationshipSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-_]{1,100}$/),
  source_id: z.string().min(1),
  target_id: z.string().min(1),
  archimate_type: ArchiMateRelationshipTypeSchema,
  label: z.string().optional(),
  description: z.string().optional(),
  change_status: z.enum(["unchanged", "new", "change", "remove"]).default("unchanged"),
  provenance: ProvenanceSchema,
});

export type Relationship = z.infer<typeof RelationshipSchema>;

export const RelationshipFileSchema = z.object({
  relationships: z.array(RelationshipSchema),
});

export const DEFAULT_AUTO_MERGE_CONFIDENCE_THRESHOLD = 0.85;
