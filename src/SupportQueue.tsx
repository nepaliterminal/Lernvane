import { useState } from "react";
import { supportRequest, type SupportTicket } from "./supportApi";
export default function SupportQueue({ onReply }: { onReply: () => void }) {
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null),
    [drafts, write] = useState<Record<string, string>>({}),
    [error, fail] = useState(""),
    [busy, work] = useState(false);
  async function update(ticket?: SupportTicket) {
    work(true);
    fail("");
    try {
      if (ticket) {
        await supportRequest("reply", {
          id: ticket.id,
          message: drafts[ticket.id],
        });
        onReply();
        write((prev) => {
          const next = { ...prev };
          delete next[ticket.id];
          return next;
        });
      }
      setTickets((await supportRequest("queue", {})).tickets ?? []);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      work(false);
    }
  }
  return (
    <section className="panel">
      <h2>Max priority support</h2>
      <p>
        Oldest unanswered requests first. Replies appear in the member’s Max
        desk.
      </p>
      <button disabled={busy} onClick={() => update()}>
        Load pending requests
      </button>
      {error && <p role="alert">{error}</p>}
      {tickets?.length === 0 && <p>No pending requests.</p>}
      {tickets?.map((t) => (
        <form
          key={t.id}
          onSubmit={(e) => {
            e.preventDefault();
            update(t);
          }}
        >
          <h3>Request · {new Date(t.created_at).toLocaleString()}</h3>
          <p>{t.message}</p>
          <label className="field">
            Reply
            <textarea
              required
              maxLength={1000}
              value={drafts[t.id] ?? ""}
              onChange={(e) => write({ ...drafts, [t.id]: e.target.value })}
            />
          </label>
          <button disabled={busy || !drafts[t.id]?.trim()}>Send reply</button>
        </form>
      ))}
    </section>
  );
}
