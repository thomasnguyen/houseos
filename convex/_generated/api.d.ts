/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as accounts from "../accounts.js";
import type * as asks from "../asks.js";
import type * as assemblyai from "../assemblyai.js";
import type * as chats from "../chats.js";
import type * as crons from "../crons.js";
import type * as firecrawl from "../firecrawl.js";
import type * as hedra from "../hedra.js";
import type * as houses from "../houses.js";
import type * as http from "../http.js";
import type * as memory from "../memory.js";
import type * as model from "../model.js";
import type * as photon from "../photon.js";
import type * as presence from "../presence.js";
import type * as products from "../products.js";
import type * as rooms from "../rooms.js";
import type * as status from "../status.js";
import type * as supermemory from "../supermemory.js";
import type * as utils_access from "../utils/access.js";
import type * as utils_address from "../utils/address.js";
import type * as utils_clean from "../utils/clean.js";
import type * as utils_core from "../utils/core.js";
import type * as utils_examples from "../utils/examples.js";
import type * as utils_find from "../utils/find.js";
import type * as utils_limits from "../utils/limits.js";
import type * as utils_links from "../utils/links.js";
import type * as utils_main from "../utils/main.js";
import type * as utils_numbers from "../utils/numbers.js";
import type * as utils_page from "../utils/page.js";
import type * as utils_partner from "../utils/partner.js";
import type * as utils_pieces from "../utils/pieces.js";
import type * as utils_prices from "../utils/prices.js";
import type * as utils_quotes from "../utils/quotes.js";
import type * as utils_readings from "../utils/readings.js";
import type * as utils_relay from "../utils/relay.js";
import type * as utils_report from "../utils/report.js";
import type * as utils_shapes from "../utils/shapes.js";
import type * as utils_sizes from "../utils/sizes.js";
import type * as utils_texting from "../utils/texting.js";
import type * as voice from "../voice.js";
import type * as workos from "../workos.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  accounts: typeof accounts;
  asks: typeof asks;
  assemblyai: typeof assemblyai;
  chats: typeof chats;
  crons: typeof crons;
  firecrawl: typeof firecrawl;
  hedra: typeof hedra;
  houses: typeof houses;
  http: typeof http;
  memory: typeof memory;
  model: typeof model;
  photon: typeof photon;
  presence: typeof presence;
  products: typeof products;
  rooms: typeof rooms;
  status: typeof status;
  supermemory: typeof supermemory;
  "utils/access": typeof utils_access;
  "utils/address": typeof utils_address;
  "utils/clean": typeof utils_clean;
  "utils/core": typeof utils_core;
  "utils/examples": typeof utils_examples;
  "utils/find": typeof utils_find;
  "utils/limits": typeof utils_limits;
  "utils/links": typeof utils_links;
  "utils/main": typeof utils_main;
  "utils/numbers": typeof utils_numbers;
  "utils/page": typeof utils_page;
  "utils/partner": typeof utils_partner;
  "utils/pieces": typeof utils_pieces;
  "utils/prices": typeof utils_prices;
  "utils/quotes": typeof utils_quotes;
  "utils/readings": typeof utils_readings;
  "utils/relay": typeof utils_relay;
  "utils/report": typeof utils_report;
  "utils/shapes": typeof utils_shapes;
  "utils/sizes": typeof utils_sizes;
  "utils/texting": typeof utils_texting;
  voice: typeof voice;
  workos: typeof workos;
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
  photon: import("@photon-ai/convex/_generated/component.js").ComponentApi<"photon">;
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
};
