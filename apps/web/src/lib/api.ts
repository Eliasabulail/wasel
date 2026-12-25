/** Compatibility shim. New code uses lib/adapters + lib/queries;
 *  pages and components must not import this module. */
export { API_URL, HttpError, http as api, httpPost as post } from "./http";
