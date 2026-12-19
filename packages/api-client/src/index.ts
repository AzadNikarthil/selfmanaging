import createClient from "openapi-fetch";
import type { paths, components } from "./schema";

export type Schemas = components["schemas"];

/** Typed REST client shared by the web and Android apps. baseUrl e.g. http://localhost:3000/api/v1 */
export function createApi(baseUrl: string) {
  return createClient<paths>({ baseUrl });
}
export * from "./auth";
export * from "./plan";
export * from "./logs";
