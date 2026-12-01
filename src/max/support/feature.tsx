import { useEffect, useState } from "react";
import type { MaxToolProps } from "../../maxTools";
import { supportRequest, type SupportTicket } from "../../supportApi";
export const title = "Priority support";
export default function Support(props: MaxToolProps) {
  return <Conversation key={props.user.uid} user={props.user} />;
}
function Conversation({ user }: Pick<MaxToolProps, "user">) {
  const [ticket, setTicket] = useState<SupportTicket | null>(null),
    [message, write] = useState(""),
    [error, fail] = useState(""),
    [busy, work] = useState(false),
    [loaded, ready] = useState(false),
    [version, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    ready(false);
    fail("");
    user
      .getIdToken()
      .then((token) => supportRequest("mine", {}, token, controller.signal))
      .then(({ ticket }) => {
        if (!controller.signal.aborted) {
          setTicket(ticket ?? null);
          ready(true);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message);
      });
    return () => controller.abort();
  }, [user, version]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    work(true);
    fail("");
    try {
      const data = await supportRequest(
        "send",
        { message, ...(ticket ? { id: ticket.id } : {}) },
        await user.getIdToken(),
      );
      setTicket(data.ticket ?? null);
      write("");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      work(false);
    }
  }
  return (
    <section className="panel">
      <h2>Priority support</h2>
      <p>
        Your request goes to the Lernvane owner. Check here for their reply. Don’t
        include passwords, card details or private study notes.
      </p>
      <button disabled={busy} onClick={() => refresh((v) => v + 1)}>
        Refresh status
      </button>
      {error && <p role="alert">{error}</p>}
      {loaded && ticket && (
        <>
          <h3>Your latest request</h3>
          <p>{ticket.message}</p>
          <strong>
            {ticket.reply ? "Owner reply" : "Waiting for a reply"}
          </strong>
          {ticket.reply && <p>{ticket.reply}</p>}
        </>
      )}
      {loaded && (!ticket || ticket.reply) && (
        <form onSubmit={send}>
          <label className="field">
            New support request
            <textarea
              value={message}
              required
              maxLength={1000}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <button disabled={busy || !message.trim()}>Send request</button>
          {ticket && <p>This replaces your answered request.</p>}
        </form>
      )}
    </section>
  );
}
