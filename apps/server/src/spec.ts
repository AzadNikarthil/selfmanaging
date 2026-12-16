import { readFileSync } from "node:fs";
import { parse } from "yaml";

export const specPath = new URL("../../../openapi.yaml", import.meta.url);
export const spec = parse(readFileSync(specPath, "utf8"));

/** The spec's component schemas as one shared schema, so route schemas can $ref "spec#/$defs/<Name>". */
export const sharedSchema = { $id: "spec", $defs: spec.components.schemas };

/** Request body schema for (path, method) taken from openapi.yaml, refs pointed at the shared schema. */
export function bodySchema(path: string, method: string) {
  const s = spec.paths[path][method].requestBody.content["application/json"].schema;
  return JSON.parse(JSON.stringify(s).replaceAll('"#/components/schemas/', '"spec#/$defs/'));
}
