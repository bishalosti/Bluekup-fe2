import { getCountries, getCountryCallingCode, type CountryCode } from "libphonenumber-js";

export interface Country {
  code: CountryCode;
  name: string;
  dial: string;
  flag: string;
}

export const flagOf = (iso: string) =>
  iso.length === 2 ? String.fromCodePoint(...[...iso.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : "";

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

/** Common destinations and source countries first, then the rest alphabetically. */
const PINNED: CountryCode[] = ["NP", "IN", "AE", "SA", "QA", "KW", "OM", "BH", "MY", "JP", "KR", "RO", "PL", "HR", "MT"];

let cache: Country[] | null = null;
export function countries(): Country[] {
  if (cache) return cache;
  const all = getCountries().map((code) => ({
    code,
    name: regionNames.of(code) ?? code,
    dial: `+${getCountryCallingCode(code)}`,
    flag: flagOf(code),
  }));
  all.sort((a, b) => a.name.localeCompare(b.name));
  const pinned = PINNED.map((c) => all.find((x) => x.code === c)!).filter(Boolean);
  cache = [...pinned, ...all.filter((c) => !PINNED.includes(c.code))];
  return cache;
}

/** Finds a country by ISO code or English name (API stores free text). */
export function findCountry(value?: string | null): Country | undefined {
  if (!value) return undefined;
  const v = value.trim().toLowerCase();
  return countries().find((c) => c.code.toLowerCase() === v || c.name.toLowerCase() === v);
}

/** Display name for a stored country (ISO code or free text). */
export const countryName = (value?: string | null) => (value ? (findCountry(value)?.name ?? value) : "");

/** Default phone country: tenant country when known, else Nepal (+977) (spec 6.4). */
export function defaultPhoneCountry(tenantCountry?: string | null): CountryCode {
  return findCountry(tenantCountry)?.code ?? "NP";
}

export interface Currency {
  code: string;
  name: string;
}

const PINNED_CURRENCIES = ["AED", "SAR", "QAR", "KWD", "OMR", "BHD", "MYR", "JPY", "KRW", "EUR", "USD", "NPR", "INR"];
let currencyCache: Currency[] | null = null;
export function currencies(): Currency[] {
  if (currencyCache) return currencyCache;
  const names = new Intl.DisplayNames(["en"], { type: "currency" });
  const codes: string[] = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("currency") ?? PINNED_CURRENCIES;
  const all = codes.map((code) => ({ code, name: names.of(code) ?? code }));
  const pinned = PINNED_CURRENCIES.map((c) => all.find((x) => x.code === c)).filter(Boolean) as Currency[];
  currencyCache = [...pinned, ...all.filter((c) => !PINNED_CURRENCIES.includes(c.code))];
  return currencyCache;
}
