// Countries Praxxt can serve, with the currency its schools are invoiced in.
// Add a row here to open a new country.
export const COUNTRIES = [
  { code: "GH", name: "Ghana", currency: "GHS" },
  { code: "NG", name: "Nigeria", currency: "NGN" },
  { code: "KE", name: "Kenya", currency: "KES" },
  { code: "UG", name: "Uganda", currency: "UGX" },
  { code: "TZ", name: "Tanzania", currency: "TZS" },
  { code: "RW", name: "Rwanda", currency: "RWF" },
  { code: "ZA", name: "South Africa", currency: "ZAR" },
  { code: "SL", name: "Sierra Leone", currency: "SLE" },
  { code: "LR", name: "Liberia", currency: "LRD" },
  { code: "GM", name: "The Gambia", currency: "GMD" },
  { code: "GB", name: "United Kingdom", currency: "GBP" },
  { code: "US", name: "United States", currency: "USD" },
] as const;

export type CountryCode = (typeof COUNTRIES)[number]["code"];

export function countryByCode(code: string) {
  return COUNTRIES.find((c) => c.code === code) ?? null;
}

export function countryName(code: string): string {
  return countryByCode(code)?.name ?? code;
}
