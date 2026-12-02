import { useEffect, useRef, useState } from "react";
import { QrCode } from "lucide-react";

export type PacketPhoneUser = { getIdToken: () => Promise<string> };
type Transfer = {
  id: string;
  url: string;
  image: string;
  deadline: number;
  key: CryptoKey;
};

class TransferError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request(
  user: PacketPhoneUser,
  query: string,
  signal?: AbortSignal,
  keepalive = false,
) {
  const response = await fetch("/api/packet-transfer?" + query, {
    method: "POST",
    headers: { Authorization: "Bearer " + (await user.getIdToken()) },
    signal,
    keepalive,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new TransferError(
      data.error || "Phone transfer failed.",
      response.status,
    );
  }
  return response;
}

async function photo(response: Response, key: CryptoKey, page: number) {
  const sealed = new Uint8Array(await response.arrayBuffer());
  const plain = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: sealed.subarray(0, 12),
      additionalData: Uint8Array.of(page),
    },
    key,
    sealed.subarray(12),
  );
  const header = new Uint8Array(plain, 0, Math.min(3, plain.byteLength));
  if (header[0] !== 255 || header[1] !== 216 || header[2] !== 255)
    throw new TransferError(
      "The phone sent an unreadable photo. Start another transfer.",
      422,
    );
  return new File([plain], `Phone page ${page}.jpg`, { type: "image/jpeg" });
}

export default function PacketPhoneTransfer({
  user,
  disabled,
  onPhotos,
  setActive,
}: {
  user: PacketPhoneUser;
  disabled: boolean;
  onPhotos: (files: File[]) => void;
  setActive: (active: boolean) => void;
}) {
  const [transfer, setTransfer] = useState<Transfer>();
  const [starting, setStarting] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  async function start() {
    if (starting || transfer || disabled) return;
    if (!globalThis.crypto?.subtle) {
      setError("Phone transfers require a secure HTTPS connection.");
      return;
    }
    setError("");
    setStatus("");
    setStarting(true);
    setActive(true);
    let id: string | undefined;
    let opened = false;
    try {
      const raw = crypto.getRandomValues(new Uint8Array(32));
      const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
        "decrypt",
      ]);
      const { toDataURL } = await import("qrcode");
      if (!live.current) return;
      const response = await request(
        user,
        "action=create",
        AbortSignal.timeout(15000),
      );
      const created = await response.json();
      id = created.id;
      const url = new URL("/packet-upload", location.origin);
      url.hash =
        created.token +
        "." +
        btoa(String.fromCharCode(...raw))
          .replace(/\+/g, "-")
          .replace(/\//g, "_")
          .replace(/=+$/, "");
      const image = await toDataURL(url.href, {
        width: 256,
        errorCorrectionLevel: "M",
      });
      if (!live.current) return;
      setTransfer({
        id: created.id,
        url: url.href,
        image,
        deadline: performance.now() + 15 * 60 * 1000,
        key,
      });
      setStatus("Waiting for your phone…");
      id = undefined;
      opened = true;
    } catch (cause) {
      if (live.current)
        setError(
          cause instanceof TransferError
            ? cause.message
            : "Couldn’t start a phone transfer. Try again or use files on this device.",
        );
    } finally {
      if (id)
        void request(user, "action=close&id=" + id, undefined, true).catch(
          () => {},
        );
      if (live.current) {
        setStarting(false);
        if (!opened) setActive(false);
      }
    }
  }

  useEffect(() => {
    if (!transfer) return;
    const ctl = new AbortController();
    const id = "&id=" + transfer.id;
    let timer: ReturnType<typeof setTimeout>;
    setActive(true);
    const get = (query: string) =>
      request(
        user,
        query + id,
        AbortSignal.any([ctl.signal, AbortSignal.timeout(15000)]),
      );
    async function poll() {
      if (ctl.signal.aborted || !transfer) return;
      try {
        if (performance.now() >= transfer.deadline)
          throw new TransferError(
            "The QR code expired. Start another transfer.",
            410,
          );
        const { ready, count } = await (await get("action=status")).json();
        if (ctl.signal.aborted) return;
        if (!ready) {
          setStatus(
            count
              ? `Receiving photos… ${count} sent so far.`
              : "Waiting for your phone…",
          );
          timer = setTimeout(poll, 2000);
          return;
        }
        setStatus("Opening your phone photos…");
        const files = [];
        for (let page = 1; page <= count; page++)
          files.push(
            await photo(
              await get("action=page&page=" + page),
              transfer.key,
              page,
            ),
          );
        if (ctl.signal.aborted) return;
        onPhotos(files);
        setStatus(
          `Received ${files.length} ${files.length === 1 ? "photo" : "photos"} from your phone.`,
        );
        setTransfer(undefined);
      } catch (cause) {
        if (ctl.signal.aborted) return;
        if (
          cause instanceof TransferError &&
          [401, 410, 422].includes(cause.status)
        ) {
          setError(cause.message);
          setStatus("");
          setTransfer(undefined);
        } else if (
          cause instanceof DOMException &&
          cause.name === "OperationError"
        ) {
          setError(
            "Couldn’t open those photos. Start another transfer and retake them.",
          );
          setStatus("");
          setTransfer(undefined);
        } else {
          setStatus("Couldn’t receive the photos yet. Retrying…");
          timer = setTimeout(poll, 3000);
        }
      }
    }
    timer = setTimeout(poll, 1000);
    return () => {
      ctl.abort();
      clearTimeout(timer);
      setActive(false);
      void request(user, "action=close" + id, undefined, true).catch(() => {});
    };
  }, [transfer, user, onPhotos, setActive]);

  return (
    <div className="packet-phone-transfer">
      {!transfer ? (
        <button type="button" onClick={start} disabled={disabled || starting}>
          <QrCode size={16} aria-hidden="true" />{" "}
          {starting ? "Starting transfer…" : "Use phone camera"}
        </button>
      ) : (
        <>
          <img
            src={transfer.image}
            alt="QR code for this review packet"
            width={192}
            height={192}
          />
          <p className="small">
            Scan with your phone’s camera. No phone sign-in needed. The code
            expires in 15 minutes.
          </p>
          <div className="row">
            <a href={transfer.url} target="_blank" rel="noreferrer">
              Open upload link
            </a>
            <button
              type="button"
              onClick={() => {
                setTransfer(undefined);
                setStatus("Phone transfer canceled.");
              }}
            >
              Cancel transfer
            </button>
          </div>
        </>
      )}
      {status && (
        <p role="status" className="small">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="curriculum-error">
          {error}
        </p>
      )}
    </div>
  );
}
