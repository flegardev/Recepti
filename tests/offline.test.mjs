import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const worker = readFileSync("dist/sw.js", "utf8");
const recipes = JSON.parse(readFileSync("src/data/recipes.json", "utf8"));
const route = "/recepti/" + recipes[0].slug;
const origin = "https://cookbook.example";

function navigate(path, status, cached = ["/", route]) {
  const handlers = {};
  runInNewContext(worker, {
    URL, Response, location: { origin },
    self: { addEventListener: (type, fn) => (handlers[type] = fn) },
    fetch: async () => {
      if (!status) throw new TypeError("Disconnected");
      return new Response("network", { status });
    },
    caches: {
      open: async () => ({
        match: async (key) => cached.includes(key) ? new Response(key) : undefined,
      }),
    },
  });
  let result;
  handlers.fetch({
    request: { url: origin + path, method: "GET", mode: "navigate" },
    respondWith: (response) => (result = response),
  });
  return result;
}

test("every recipe has a generated page and precache entry", () => {
  const urls = JSON.parse(worker.match(/urls=(\[.*\]);/)[1]);
  for (const { slug } of recipes) {
    assert.ok(urls.includes("/recepti/" + slug));
    assert.match(readFileSync("dist/recepti/" + slug + ".html", "utf8"), /rel="canonical"/);
  }
});

test("disconnection prefers the recipe, then the cached shell", async () => {
  assert.equal(await (await navigate(route + "/?from=home")).text(), route);
  assert.equal(await (await navigate(route, null, ["/"])).text(), "/");
  assert.equal((await navigate(route, null, [])).type, "error");
});

test("temporary server failure falls back only on a known route", async () => {
  assert.equal(await (await navigate(route, 503)).text(), route);
  assert.equal((await navigate("/unknown", 503)).status, 503);
  assert.equal((await navigate(route, 503, [])).status, 503);
});

test("online content, permission errors and missing pages pass through", async () => {
  for (const status of [200, 401, 403, 404]) {
    const response = await navigate(route, status);
    assert.equal(response.status, status);
    assert.equal(await response.text(), "network");
  }
});
