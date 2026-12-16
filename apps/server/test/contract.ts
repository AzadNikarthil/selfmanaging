import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { parse } from "yaml";
import { specPath } from "../src/spec.js";

const spec = parse(readFileSync(specPath, "utf8"));
const ajv = new Ajv2020.default({ strict: false, allErrors: true });
addFormats.default(ajv);
ajv.addSchema({ $id: "spec", components: spec.components });

/** Assert a response body matches the OpenAPI response schema for (path, method, status). */
export function expectMatchesSpec(path: string, method: string, status: number, body: unknown) {
  let res = spec.paths[path]?.[method]?.responses?.[String(status)];
  if (res?.$ref) res = spec.components.responses[res.$ref.split("/").pop()];
  if (!res) throw new Error(`No spec for ${method.toUpperCase()} ${path} ${status}`);
  const schema = JSON.parse(JSON.stringify(res.content["application/json"].schema).replaceAll('"#/components', '"spec#/components'));
  const validate = ajv.compile(schema);
  if (!validate(body)) throw new Error(`Spec mismatch: ${ajv.errorsText(validate.errors)}`);
}
