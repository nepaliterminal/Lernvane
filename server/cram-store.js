import pg from "pg";
import { emptyWallet } from "./cram-economy.js";

let pool;
export function databasePool(env) {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: env.CRAMLY_DATABASE_URL,
      max: 3,
      connectionTimeoutMillis: 5000,
    });
    // pg removes the disconnected idle client; don't let its error exit the web server.
    pool.on("error", () => console.warn("Crams database connection closed."));
  }
  return pool;
}
export function walletStore(env) {
  return postgresWallet(databasePool(env));
}

export function postgresWallet(db) {
  return {
    async hasReceipt(account, event) {
      const result = await db.query(
        "SELECT 1 FROM cram_receipts WHERE account=$1 AND event=$2",
        [account, event],
      );
      return !!result.rowCount;
    },
    async recordOrder(id, account, pack, { units, cents }) {
      await db.query(
        "INSERT INTO cram_orders (session_id,account,pack,units,cents) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
        [id, account, pack, units, cents],
      );
    },
    async order(id) {
      const { rows } = await db.query(
        "SELECT account,pack,units,cents FROM cram_orders WHERE session_id=$1",
        [id],
      );
      return rows[0];
    },
    async read(account) {
      const {
        rows: [row],
      } = await db.query(
        "SELECT state, version FROM cram_wallets WHERE account=$1",
        [account],
      );
      return { ...emptyWallet(), ...row?.state, version: row?.version ?? 0 };
    },
    async change(account, event, apply) {
      const tx = await db.connect();
      try {
        await tx.query("BEGIN");
        await tx.query(
          "INSERT INTO cram_wallets (account) VALUES ($1) ON CONFLICT DO NOTHING",
          [account],
        );
        const {
          rows: [row],
        } = await tx.query(
          "SELECT state, version FROM cram_wallets WHERE account=$1 FOR UPDATE",
          [account],
        );
        const state = { ...emptyWallet(), ...row.state };
        const previous = state.balance;
        let version = row.version;
        const seen =
          event &&
          (
            await tx.query(
              "SELECT 1 FROM cram_receipts WHERE account=$1 AND event=$2",
              [account, event],
            )
          ).rowCount;
        if (!seen && apply(state)) {
          if (!Number.isSafeInteger(state.balance) || state.balance < 0)
            throw Error("Invalid balance");
          await tx.query(
            "UPDATE cram_wallets SET state=$2, version=version+1 WHERE account=$1",
            [account, state],
          );
          version++;
        }
        if (!seen && event)
          await tx.query(
            "INSERT INTO cram_receipts (account,event,delta) VALUES ($1,$2,$3)",
            [account, event, state.balance - previous],
          );
        await tx.query("COMMIT");
        return { ...state, version };
      } catch (error) {
        await tx.query("ROLLBACK");
        throw error;
      } finally {
        tx.release();
      }
    },
  };
}
