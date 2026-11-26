import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import renderer from "react-test-renderer";
import { createServer } from "vite";
import { createToolExitGuard } from "../src/maxTools.ts";

test("canceling a tool switch keeps the microphone and its resulting audio; confirming releases it", async (t) => {
  const vite = await createServer({
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  t.after(() => vite.close());
  const { default: MaxDesk } = await vite.ssrLoadModule("/src/MaxDesk.tsx");
  let discard = false;
  const prompts = [];
  globalThis.window = Object.assign(new EventTarget(), {
    confirm(message) {
      prompts.push(message);
      return discard;
    },
  });
  let stopped = 0;
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: async () => ({
        getTracks: () => [{ stop: () => stopped++ }],
      }),
    },
  });
  globalThis.MediaRecorder = class {
    static isTypeSupported() {
      return true;
    }
    mimeType = "audio/webm";
    state = "inactive";
    start() {
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
      this.ondataavailable?.({ data: new Blob(["lecture"]) });
      this.onstop?.();
    }
  };
  t.after(() => {
    delete globalThis.MediaRecorder;
    delete navigator.mediaDevices;
    delete globalThis.window;
  });
  const guard = createToolExitGuard();
  const destinations = [];
  let desk;
  renderer.act(() => {
    function Workspace() {
      const [s, set] = React.useState({
        subjects: [{ id: "bio", name: "Biology" }],
        notes: [],
      });
      return React.createElement(MaxDesk, {
        toolExit: guard,
        s,
        set,
        subject: "bio",
        settings: { provider: "offline" },
        notify() {},
        go(page) {
          if (guard.canLeave()) destinations.push(page);
        },
      });
    }
    desk = renderer.create(React.createElement(Workspace));
  });
  try {
    const picker = () => desk.root.findAllByType("select")[0];
    const choose = (value) =>
      renderer.act(() => picker().props.onChange({ target: { value } }));
    const button = (label) =>
      desk.root.findAllByType("button").find((b) => b.children.includes(label));
    const lecture = picker()
      .findAllByType("option")
      .find((o) => o.children.includes("Record a lecture")).props.value;

    choose(lecture);
    await renderer.act(async () => {
      await button("Record lecture").props.onClick();
    });
    choose("");
    assert.match(prompts.pop(), /microphone will stop/);
    assert.equal(picker().props.value, lecture);
    assert.ok(button("Stop recording"));
    assert.equal(stopped, 0);

    renderer.act(() => button("Stop recording").props.onClick());
    choose("");
    assert.match(prompts.pop(), /unsaved capture/);
    assert.match(desk.root.findByType("audio").props.src, /^blob:/);
    assert.equal(stopped, 1);
    renderer.act(() => button("Discard audio").props.onClick());
    assert.equal(guard.canLeave(), true);

    await renderer.act(async () => {
      await button("Record lecture").props.onClick();
    });
    discard = true;
    choose("");
    assert.match(prompts.pop(), /microphone will stop/);
    assert.equal(picker().props.value, "");
    assert.equal(stopped, 2);
    assert.equal(guard.canLeave(), true);
    assert.deepEqual(prompts, []);

    discard = false;
    choose(lecture);
    renderer.act(() =>
      desk.root
        .findAllByType("select")[1]
        .props.onChange({ target: { value: "live" } }),
    );
    renderer.act(() =>
      desk.root
        .findByType("textarea")
        .props.onChange({ target: { value: "Original lecture." } }),
    );
    renderer.act(() => button("Use transcript as notes").props.onClick());
    renderer.act(() =>
      desk.root
        .findByType("textarea")
        .props.onChange({ target: { value: "Edited lecture." } }),
    );
    choose("");
    assert.match(prompts.pop(), /unsaved note edits/);
    assert.equal(
      desk.root.findByType("textarea").props.value,
      "Edited lecture.",
    );
    await renderer.act(async () => {
      await button("Save notes only").props.onClick();
    });
    assert.deepEqual(destinations, ["Notes"]);
    assert.deepEqual(prompts, []);
  } finally {
    renderer.act(() => desk.unmount());
  }
});
