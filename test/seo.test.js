import assert from "node:assert/strict";
import test from "node:test";
import proxy from "../proxy.js";
import { protect } from "../server/gate.js";
import { signToken } from "../server/security.js";

const origin = "https://not-production.example";
const canonical = "https://lernvane.krynolux.work/";
const env = {
  CRAMLY_ADMIN_PASSWORD: "test-only-admin-password",
  CRAMLY_SESSION_SECRET: "test-only-signing-secret-for-seo",
};

test("signed-out homepage has consistent, indexable search and sharing metadata", async () => {
  const response = await protect(new Request(origin), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-robots-tag"), null);
  assert.match(response.headers.get("cache-control"), /private, no-store/);
  const html = await response.text();
  const head = html.match(/<head>([\s\S]+)<\/head>/)[1];
  const title = head.match(/<title>([^<]+)<\/title>/)[1];
  const description = head.match(/name="description" content="([^"]+)"/)[1];

  for (const [property, content] of Object.entries({
    type: "website",
    site_name: "Lernvane",
    title,
    description,
    url: canonical,
    image: canonical + "og-image.png",
    "image:width": "1200",
    "image:height": "630",
    "image:alt": "Lernvane — Get ready for your next test.",
  }))
    assert.ok(head.includes(`property="og:${property}" content="${content}"`));
  assert.ok(head.includes(`rel="canonical" href="${canonical}"`));
  assert.match(head, /name="robots" content="index, follow"/);
  assert.match(head, /name="twitter:card" content="summary_large_image"/);
  assert.match(head, /name="theme-color" content="#191824"/);
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  const data = JSON.parse(
    head.match(/<script type="application\/ld\+json" nonce="[^"]+">([^<]+)<\/script>/)[1],
  );
  assert.equal(data["@context"], "https://schema.org");
  const [website, app] = data["@graph"];
  assert.equal(website["@type"], "WebSite");
  assert.equal(app["@type"], "SoftwareApplication");
  assert.equal(app.applicationCategory, "EducationalApplication");
  assert.equal(app.audience.audienceType, "Students in grades 5–12");
  for (const node of [website, app]) {
    assert.equal(node.url, canonical);
    assert.equal(node.description, description);
  }
});

test("only the canonical public sign-in URL is indexable", async () => {
  const response = await protect(new Request(origin + "/signin"), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-robots-tag"), null);
  assert.ok(
    (await response.text()).includes(
      `rel="canonical" href="${canonical}signin"`,
    ),
  );
  for (const path of [
    "/signin?signup",
    "/?class-pacing=example",
    "/admin",
    "/workspace/",
  ]) {
    const response = await protect(new Request(origin + path), env);
    assert.equal(response.headers.get("x-robots-tag"), "noindex", path);
  }
});

test("Vercel rewrites only exact public crawler asset reads; signed-in root stays private", async (t) => {
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
    process.env[key] = value;
  }
  const homepage = await proxy(new Request(origin));
  assert.equal(homepage.status, 200);
  assert.equal(homepage.headers.get("x-middleware-rewrite"), null);
  assert.match(await homepage.text(), /summary_large_image/);

  for (const path of ["/robots.txt", "/sitemap.xml", "/og-image.png"]) {
    for (const method of ["GET", "HEAD"]) {
      const response = await proxy(new Request(origin + path, { method }));
      assert.equal(response.headers.get("x-robots-tag"), null);
      assert.equal(
        response.headers.get("x-middleware-rewrite"),
        origin + "/workspace" + path,
      );
    }
    assert.equal(
      (await proxy(new Request(origin + path, { method: "POST" }))).status,
      401,
    );
    assert.equal(
      (await proxy(new Request(origin + path + ".bak"))).status,
      401,
    );
    assert.equal(
      (await proxy(new Request(origin + "/workspace" + path))).status,
      401,
    );
  }

  const token = await signToken(
    "site",
    { account: "fixture" },
    Date.now() + 60000,
    env,
  );
  const response = await proxy(
    new Request(origin, {
      headers: { Cookie: "cramly_site=" + token },
    }),
  );
  assert.equal(response.headers.get("x-robots-tag"), "noindex");
  assert.equal(
    response.headers.get("x-middleware-rewrite"),
    origin + "/workspace/index.html",
  );
});
