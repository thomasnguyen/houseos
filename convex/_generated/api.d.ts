/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as asks from "../asks.js";
import type * as core from "../core.js";
import type * as crons from "../crons.js";
import type * as firecrawl from "../firecrawl.js";
import type * as hedra from "../hedra.js";
import type * as houses from "../houses.js";
import type * as http from "../http.js";
import type * as limits from "../limits.js";
import type * as page from "../page.js";
import type * as partner from "../partner.js";
import type * as presence from "../presence.js";
import type * as products from "../products.js";
import type * as rooms from "../rooms.js";
import type * as shapes from "../shapes.js";
import type * as sizes from "../sizes.js";
import type * as status from "../status.js";
import type * as voice from "../voice.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  asks: typeof asks;
  core: typeof core;
  crons: typeof crons;
  firecrawl: typeof firecrawl;
  hedra: typeof hedra;
  houses: typeof houses;
  http: typeof http;
  limits: typeof limits;
  page: typeof page;
  partner: typeof partner;
  presence: typeof presence;
  products: typeof products;
  rooms: typeof rooms;
  shapes: typeof shapes;
  sizes: typeof sizes;
  status: typeof status;
  voice: typeof voice;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
};
