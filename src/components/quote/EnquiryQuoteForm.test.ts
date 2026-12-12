import assert from "node:assert/strict";
import test from "node:test";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EnquiryQuoteForm } from "./EnquiryQuoteForm";

test("page and modal form labels target unique fields", () => {
  const html = renderToStaticMarkup(createElement(Fragment, null,
    createElement(EnquiryQuoteForm, { variant: "page" }),
    createElement(EnquiryQuoteForm, { variant: "modal" }),
  ));
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  const labels = [...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g)].map((m) => m[1]);
  assert(ids.length > 0 && labels.length > 0);
  assert.equal(new Set(ids).size, ids.length, "coexisting forms must not duplicate IDs");
  for (const target of labels) {
    assert.equal(ids.filter((id) => id === target).length, 1, `label target ${target} must identify one field`);
  }
  assert.equal(labels.length, ids.length, "every rendered input/select has a label");
});

test("both form variants render separate postcode lookups and optional manual street inputs", () => {
  for (const variant of ["page", "modal"] as const) {
    const html = renderToStaticMarkup(createElement(EnquiryQuoteForm, { variant }));
    for (const side of ["collection", "delivery"]) {
      assert.match(html, new RegExp('<button[^>]*type="button"[^>]*aria-label="Find ' + side + ' address"'));
      const field = html.match(new RegExp('<input[^>]*name="' + side + 'Address"[^>]*>'))?.[0];
      assert.ok(field, "manual street field is visible before looking up an address");
      assert.doesNotMatch(field, /\brequired\b/);
    }
  }
});

test("the phone field is required in the page and modal", () => {
  for (const variant of ["page", "modal"] as const) {
    const html = renderToStaticMarkup(createElement(EnquiryQuoteForm, { variant }));
    const phone = html.match(/<input[^>]*name="phone"[^>]*>/)?.[0];
    assert.ok(phone);
    assert.match(phone, /\brequired=""/);
    assert.match(phone, /type="tel"/);
  }
});
