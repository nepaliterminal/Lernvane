import { configuration, privateHeaders, sessions } from "./security.js";
import { database } from "./database.js";
import { stripeClient } from "./entitlements.js";

export async function handleTrialCampaign(request, env = process.env) {
  const reply = (data, status = 200) => Response.json(data, {status, headers:privateHeaders()});
  if (!configuration(env).ready) return reply({error:"Configuration unavailable."},503);
  if (request.method === "GET") {
    if (!(await sessions(request,env)).admin) return reply({error:"Owner access required."},403);
  } else if (request.method === "POST") {
    if (request.headers.get("origin") !== new URL(request.url).origin) return reply({error:"Invalid origin."},403);
  } else return reply({error:"Unsupported method."},405);
  try {
    const visitor = request.headers.get("x-cramly-visit");
    if (request.method === "POST" && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(visitor || ""))
      return reply({error:"Invalid visit."},400);
    const db = database(env);
    await db.query("CREATE TABLE IF NOT EXISTS cramly_trial_link_visits (visitor uuid PRIMARY KEY)");
    if (request.method === "POST") {
      await db.query("INSERT INTO cramly_trial_link_visits(visitor) VALUES ($1) ON CONFLICT DO NOTHING",[visitor]);
      return reply({ok:true});
    }
    const { rows } = await db.query("SELECT count(*)::int AS visits FROM cramly_trial_link_visits");
    let trials = 0;
    for await (const sub of stripeClient(env).subscriptions.search({query:"metadata['promo_campaign']:'seven-days-free'",limit:100}))
      if (sub.trial_start) trials++;
    return reply({visits: rows[0].visits, trials});
  } catch {
    return reply({error:"Campaign analytics are temporarily unavailable."},503);
  }
}
