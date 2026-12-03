import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import renderer from "react-test-renderer";
import { createServer } from "vite";

const { act } = renderer;

test("Hands-free and Voice Tutor share Kokoro and label the system voice", async (t) => {
  const vite = await createServer({
    appType: "custom",
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const [{ default: HandsFreeStudy }, { default: VoiceTutor }] =
    await Promise.all([
      vite.ssrLoadModule("/src/HandsFreeStudy.tsx"),
      vite.ssrLoadModule("/src/max/tutors/VoiceTutor.tsx"),
    ]);

  const spoken = [];
  const workers = [];
  const premium = { name: "Enhanced", localService: true, lang: "en-US" };
  class Worker {
    constructor() {
      workers.push(this);
      this.sent = [];
    }
    postMessage(data) {
      this.sent.push(data);
    }
    terminate() {}
  }
  const browser = {
    Worker,
    WebAssembly,
    AudioContext: class {
      state = "running";
      async close() {}
    },
    speechSynthesis: {
      getVoices: () => [premium],
      speak: (utterance) => spoken.push(utterance),
      cancel() {},
    },
    SpeechSynthesisUtterance: class {
      constructor(text) {
        this.text = text;
      }
    },
  };
  for (const [key, value] of Object.entries({
    window: browser,
    document: { documentElement: { lang: "en" } },
    Worker,
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }

  function mount(component, props) {
    let app;
    act(() => {
      app = renderer.create(React.createElement(component, props));
    });
    return app;
  }
  function click(app, label) {
    const button = app.root
      .findAllByType("button")
      .find((node) =>
        node.children.some(
          (child) => typeof child === "string" && child.trim() === label,
        ),
      );
    assert.ok(button, label);
    act(() => button.props.onClick());
  }
  const plan = {
    test: { title: "Cell quiz", days: 0, subject: "bio" },
    topics: [],
    steps: [],
  };
  const study = mount(HandsFreeStudy, { plan, quizzes: [], mistakes: [] });
  try {
    click(study, "Start");
    assert.match(JSON.stringify(study.toJSON()), /Loading Kokoro/);
    assert.equal(spoken.length, 0);
    act(() => workers[0].onmessage({ data: { kind: "error" } }));
    assert.match(
      JSON.stringify(study.toJSON()),
      /Voice: System.*Kokoro couldn’t start/,
    );
    assert.equal(spoken[0].voice, premium);
  } finally {
    act(() => study.unmount());
  }

  const tutor = mount(VoiceTutor, {
    ai: async () => "Reply",
    notes: [],
    visible: true,
  });
  try {
    act(() =>
      tutor.root
        .findAllByType("textarea")[0]
        .props.onChange({ target: { value: "Read this" } }),
    );
    click(tutor, "Read passage aloud");
    assert.match(JSON.stringify(tutor.toJSON()), /Loading Kokoro/);
    assert.equal(spoken.length, 1);
    const select = tutor.root.findByType("select");
    act(() => select.props.onChange({ target: { value: "system" } }));
    assert.match(JSON.stringify(tutor.toJSON()), /Voice: System \(selected\)/);
    assert.equal(spoken[1].text, "Read this");
    assert.equal(spoken[1].voice, premium);
    act(() => workers[1].onmessage({ data: { kind: "ready" } }));
    assert.deepEqual(workers[1].sent, [{ kind: "load" }]);
  } finally {
    act(() => tutor.unmount());
  }

  delete browser.Worker;
  const unsupported = mount(HandsFreeStudy, {
    plan,
    quizzes: [],
    mistakes: [],
  });
  try {
    assert.match(
      JSON.stringify(unsupported.toJSON()),
      /Voice: System.*Kokoro isn’t supported/,
    );
    click(unsupported, "Start");
    assert.equal(spoken[2].voice, premium);
  } finally {
    act(() => unsupported.unmount());
  }
});
