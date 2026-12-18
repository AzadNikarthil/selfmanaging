import { readFileSync } from "node:fs";
import { parse } from "yaml";

export const specPath = new URL("../../../openapi.yaml", import.meta.url);
export const spec = parse(readFileSync(specPath, "utf8"));

/** The spec's component schemas as one shared schema, so route schemas can $ref "spec#/$defs/<Name>". */
export const sharedSchema = {
  $id: "spec",
  $defs: JSON.parse(JSON.stringify(spec.components.schemas).replaceAll('"#/components/schemas/', '"#/$defs/')),
};

/** Request body schema for (path, method) taken from openapi.yaml, refs pointed at the shared schema. */
export function bodySchema(path: string, method: string) {
  const s = spec.paths[path][method].requestBody.content["application/json"].schema;
  return JSON.parse(JSON.stringify(s).replaceAll('"#/components/schemas/', '"spec#/$defs/'));
}

const toShared = (s: unknown) => JSON.parse(JSON.stringify(s).replaceAll('"#/components/schemas/', '"spec#/$defs/'));

/** Path + query parameter schemas for (path, method), as Fastify `params` / `querystring` schemas. */
export function paramSchemas(path: string, method: string) {
  const params = (spec.paths[path][method].parameters ?? []) as { name: string; in: string; required?: boolean; schema: unknown }[];
  const group = (where: string) => {
    const ps = params.filter((p) => p.in === where);
    if (!ps.length) return undefined;
    return {
      type: "object", additionalProperties: false,
      properties: Object.fromEntries(ps.map((p) => [p.name, toShared(p.schema)])),
      required: ps.filter((p) => p.required).map((p) => p.name),
    };
  };
  const [params_, querystring] = [group("path"), group("query")];
  return { ...(params_ && { params: params_ }), ...(querystring && { querystring }) };
}
