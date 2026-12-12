import assert from "node:assert/strict";
import test from "node:test";
import { SECURITY_HEADERS } from "./security-headers";
import { lookupPostcodeAddresses, normaliseLookupPostcode } from "./postcode-address-lookup";

test("only a complete UK postcode is normalized for lookup", () => {
  assert.equal(normaliseLookupPostcode(" sw190aa "), "SW19 0AA");
  assert.equal(normaliseLookupPostcode(" eC1a  1bB "), "EC1A 1BB");
  assert.equal(normaliseLookupPostcode("SW19"), null);
  assert.equal(normaliseLookupPostcode("10 Example Street"), null);
});

test("the standalone POST sends only the normalized postcode, never credentials", async () => {
  const signal = new AbortController().signal;
  const expectedUrl = "https://roofing-wimbledon.co.uk/api/shared-addresses";
  const fetcher: typeof fetch = async (url, options) => {
    assert.equal(url, expectedUrl);
    assert.deepEqual(options, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"postcode":"SW19 0AA"}',
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal,
    });
    return Response.json({
      ok: true,
      addresses: [" 1 Example Street ", "2 Example Street", "1 Example Street", null, {}, "", "x".repeat(301)],
    });
  };
  assert.deepEqual(await lookupPostcodeAddresses(" sw190aa ", signal, fetcher), [
    "1 Example Street",
    "2 Example Street",
  ]);
});

test("empty results are safe and bad/quota results fall back instead of making an enquiry", async () => {
  assert.deepEqual(
    await lookupPostcodeAddresses("SW19 0AA", undefined, async () => Response.json({ ok: true, addresses: [] })),
    [],
  );
  await assert.rejects(
    lookupPostcodeAddresses("SW19 0AA", undefined, async () => Response.json({ ok: true, addresses: null })),
    /Address lookup unavailable/,
  );
  await assert.rejects(
    lookupPostcodeAddresses("SW19 0AA", undefined, async () => new Response("", { status: 429 })),
    /Address lookup unavailable/,
  );
  let invoked = false;
  await assert.rejects(lookupPostcodeAddresses("SW19", undefined, async () => {
    invoked = true;
    return Response.json({ ok: true, addresses: [] });
  }), /full postcode/);
  assert.equal(invoked, false);
});

test("the existing CSP permits the lookup provider only under connect-src", () => {
  const csp = SECURITY_HEADERS.find(({ key }) => key === "Content-Security-Policy")?.value;
  assert.ok(csp);
  const matching = csp.split("; ").filter((directive) => directive.includes("roofing-wimbledon.co.uk"));
  assert.equal(matching.length, 1);
  assert.equal(matching[0].split(" ")[0], "connect-src");
  assert.ok(matching[0].split(" ").includes("https://roofing-wimbledon.co.uk"));
});
