import { neon } from "@neondatabase/serverless";
import { createPool } from "../server/database.js";

export function openWorkerDatabase(env) {
  const connectionString = env.CRAMLY_DATABASE_URL;
  if (!new URL(connectionString).hostname.endsWith(".neon.tech"))
    return createPool(env);

  const sql = neon(connectionString, {
    fullResults: true,
    fetchOptions: { redirect: "manual" },
  });
  let pool;
  return {
    query: (text, params) => sql.query(text, params),
    // Interactive transactions need one connection from BEGIN through COMMIT.
    connect: () => (pool ??= createPool(env)).connect(),
    end: () => pool?.end(),
  };
}
