import type { Definition } from "./types/cds";

const codeList = (more: Definition["elements"] = {}): Definition => ({
  kind: "entity",
  includes: ["sap.common.CodeList"],
  elements: { code: { key: true, type: "cds.String" }, ...more },
});

const associationTo = (target: string): Definition => ({ kind: "type", type: "cds.Association", target });

/** The definitions of `@sap/cds/common`, as far as the rules need them. */
export const COMMON_DEFINITIONS: Record<string, Definition> = {
  cuid: { kind: "aspect", elements: { ID: { key: true, type: "cds.UUID" } } },
  managed: {
    kind: "aspect",
    elements: {
      createdAt: { type: "cds.Timestamp" },
      createdBy: { type: "User" },
      modifiedAt: { type: "cds.Timestamp" },
      modifiedBy: { type: "User" },
    },
  },
  temporal: {
    kind: "aspect",
    elements: { validFrom: { type: "cds.Timestamp" }, validTo: { type: "cds.Timestamp" } },
  },
  User: { kind: "type", type: "cds.String", length: 255 },
  Language: associationTo("sap.common.Languages"),
  Currency: associationTo("sap.common.Currencies"),
  Country: associationTo("sap.common.Countries"),
  Timezone: associationTo("sap.common.Timezones"),
  "sap.common.Locale": { kind: "type", type: "cds.String", length: 14 },
  "sap.common.Languages": codeList(),
  "sap.common.Countries": codeList(),
  "sap.common.Currencies": codeList({ symbol: { type: "cds.String" }, minorUnit: { type: "cds.Int16" } }),
  "sap.common.Timezones": codeList(),
  "sap.common.CodeList": {
    kind: "aspect",
    elements: { name: { type: "cds.String" }, descr: { type: "cds.String" } },
  },
  "sap.common.TextsAspect": {
    kind: "aspect",
    elements: { locale: { key: true, type: "sap.common.Locale" } },
  },
};
