const byId = (id) => document.getElementById(id);
const controls = byId("controls");
const camera = byId("camera");
const library = byId("library");
const send = byId("send");
const list = byId("pages");
const status = byId("status");
const error = byId("error");
const pageLimit = Number(controls.dataset.pages);
const byteLimit = Number(controls.dataset.bytes);
const link = /^#([\w-]{43})\.([\w-]{43})$/.exec(location.hash);
const photos = [];
let busy = false;
let finished = false;
let sender;

function render() {
  camera.disabled = library.disabled =
    busy || finished || photos.length >= pageLimit;
  send.disabled = busy || finished || !photos.length;
  list.replaceChildren(
    ...photos.map((photo, index) => {
      const li = document.createElement("li");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", "Remove page " + (index + 1));
      remove.disabled = busy;
      remove.onclick = () => {
        photos.splice(index, 1);
        render();
      };
      li.append(photo.name, " ", remove);
      return li;
    }),
  );
}

for (const picker of [camera, library]) {
  picker.onchange = () => {
    const added = Array.from(picker.files);
    picker.value = "";
    if (photos.length + added.length > pageLimit) {
      error.textContent = "Choose up to " + pageLimit + " photos per transfer.";
      return;
    }
    error.textContent = "";
    photos.push(...added);
    render();
  };
}

async function upload(query, body) {
  const response = await fetch("/api/packet-upload?" + query, {
    method: "POST",
    credentials: "omit",
    redirect: "error",
    headers: {
      Authorization: "Bearer " + link[1],
      "X-Packet-Sender": sender,
      ...(body ? { "Content-Type": "application/octet-stream" } : {}),
    },
    body,
    signal: AbortSignal.timeout(30000),
  });
  if (response.status === 410) {
    controls.hidden = true;
    throw Error(
      "This link has expired or been closed. Scan a new code on your computer.",
    );
  }
  if (!response.ok)
    throw Error("Couldn’t send photos. Check your connection and try again.");
  return response.json();
}

async function compress(photo) {
  if (!photo.size || photo.size > 30 * 1024 * 1024)
    throw Error("Choose a nonempty photo under 30 MB.");
  const url = URL.createObjectURL(photo);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw Error(
        "Couldn’t open “" +
          photo.name +
          "”. Take it again or choose a JPEG photo.",
      );
    }
    if (
      !image.naturalWidth ||
      image.naturalWidth * image.naturalHeight > 50000000
    )
      throw Error("This photo is too large. Crop it or take another photo.");
    const canvas = document.createElement("canvas");
    for (const size of [2400, 1800, 1400]) {
      const scale = Math.min(
        1,
        size / Math.max(image.naturalWidth, image.naturalHeight),
      );
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.85),
      );
      if (blob?.type === "image/jpeg" && blob.size <= byteLimit - 28)
        return blob.arrayBuffer();
    }
    throw Error(
      "Couldn’t prepare “" + photo.name + "”. Crop it or take another photo.",
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

function sent() {
  photos.length = 0;
  finished = true;
  try {
    sessionStorage.removeItem("packet-phone");
  } catch {}
  controls.hidden = true;
  status.textContent =
    "Photos sent. Return to your computer to read the packet.";
  history.replaceState(null, "", location.pathname);
}

async function open() {
  try {
    if (!link)
      throw Error(
        "Scan the QR code from your review packet draft to open a valid link.",
      );
    if (!crypto.subtle)
      throw Error("Phone uploads require a secure HTTPS connection.");
    sender = crypto.randomUUID();
    try {
      const saved = JSON.parse(sessionStorage.getItem("packet-phone"));
      if (saved?.token === link[1]) sender = saved.sender;
      else
        sessionStorage.setItem(
          "packet-phone",
          JSON.stringify({ token: link[1], sender }),
        );
    } catch {}
    const key = await crypto.subtle.importKey(
      "raw",
      Uint8Array.from(
        atob(link[2].replace(/-/g, "+").replace(/_/g, "/")),
        (c) => c.charCodeAt(0),
      ),
      "AES-GCM",
      false,
      ["encrypt"],
    );
    if ((await upload("action=check")).ready) {
      sent();
      return;
    }
    controls.hidden = false;
    status.textContent = "";
    send.onclick = async () => {
      busy = true;
      error.textContent = "";
      render();
      try {
        if ((await upload("action=check")).ready) {
          sent();
          return;
        }
        for (let i = 0; i < photos.length; i++) {
          status.textContent =
            "Sending page " + (i + 1) + " of " + photos.length + "…";
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const encrypted = await crypto.subtle.encrypt(
            { name: "AES-GCM", iv, additionalData: Uint8Array.of(i + 1) },
            key,
            await compress(photos[i]),
          );
          const body = new Uint8Array(iv.length + encrypted.byteLength);
          body.set(iv);
          body.set(new Uint8Array(encrypted), iv.length);
          await upload("action=page&page=" + (i + 1), body);
        }
        await upload("action=finish&count=" + photos.length);
        sent();
      } catch (cause) {
        status.textContent = "";
        error.textContent =
          cause instanceof TypeError || cause.name === "TimeoutError"
            ? "Couldn’t reach your computer’s upload link. Check your connection and try again."
            : cause.message;
      } finally {
        busy = false;
        render();
      }
    };
  } catch (cause) {
    status.textContent = "";
    error.textContent =
      cause instanceof TypeError || cause.name === "TimeoutError"
        ? "Couldn’t open this upload link. Check your connection and reload."
        : cause.message;
  }
}

render();
window.addEventListener("hashchange", () => location.reload());
void open();
