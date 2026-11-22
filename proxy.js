import { next } from "@vercel/functions";
import { protect } from "./server/gate.js";
import { privateHeaders } from "./server/security.js";
export default async function proxy(request) {
  return (await protect(request)) || next({ headers: privateHeaders() });
}
