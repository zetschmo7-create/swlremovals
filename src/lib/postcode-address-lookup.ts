const LOOKUP_URL = "https://roofing-wimbledon.co.uk/api/shared-addresses";
const FULL_UK_POSTCODE = /^(?:[A-Z]{1,2}\d[A-Z\d]?|GIR)\d[A-Z]{2}$/;

export function normaliseLookupPostcode(input: string): string | null {
  const compact = input.trim().toUpperCase().replace(/\s+/g, "");
  if (!FULL_UK_POSTCODE.test(compact)) return null;
  return compact.slice(0, -3) + " " + compact.slice(-3);
}

export async function lookupPostcodeAddresses(
  postcode: string,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<string[]> {
  const normalized = normaliseLookupPostcode(postcode);
  if (!normalized) throw new Error("Enter a full postcode");

  // This endpoint only receives the postcode, never any enquiry/contact fields.
  const response = await fetcher(LOOKUP_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ postcode: normalized }),
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal,
  });
  if (!response.ok) throw new Error("Address lookup unavailable");
  const payload: unknown = await response.json();
  if (
    !payload ||
    typeof payload !== "object" ||
    !("ok" in payload) ||
    payload.ok !== true ||
    !("addresses" in payload) ||
    !Array.isArray(payload.addresses)
  ) {
    throw new Error("Address lookup unavailable");
  }

  return [...new Set(
    payload.addresses
      .filter((address): address is string => typeof address === "string")
      .map((address) => address.trim())
      .filter((address) => address.length > 0 && address.length <= 300),
  )];
}
