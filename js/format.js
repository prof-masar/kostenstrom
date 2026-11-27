/** Österreichische Betrags- und Prozentformatierung, ohne Tracking. */

export function cents(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return null;
  return Math.round(x * 100);
}

export function fromCents(c) {
  return c / 100;
}

export function round2(n) {
  return fromCents(cents(n));
}

/** "1 350,00" mit schmalem Leerzeichen als Tausender. */
export function formatEur(n, opts = {}) {
  const { withEuro = false, minDecimals = 2, maxDecimals = 2 } = opts;
  if (n === null || n === undefined || n === "") return "";
  const x = Number(n);
  if (!Number.isFinite(x)) return "";
  const sign = x < 0 ? "−" : "";
  const abs = Math.abs(x);
  const fixed = abs.toFixed(maxDecimals);
  const teile = fixed.split(".");
  const ganze = teile[0];
  const rest = teile.length > 1 ? teile[1] : "";
  const mitTausend = ganze.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  let out = sign + mitTausend;
  const restNurNull = rest.length > 0 && /^0+$/.test(rest);
  if (maxDecimals > 0 && !(minDecimals === 0 && restNurNull)) {
    out += "," + rest;
  }
  if (withEuro) out += "\u00a0€";
  return out;
}

export function formatEurCents(c, opts) {
  if (c === null || c === undefined) return "";
  return formatEur(fromCents(c), opts);
}

export function formatPct(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return "";
  if (Math.abs(x - Math.round(x)) < 1e-9) return String(Math.round(x)) + "\u00a0%";
  return String(x).replace(".", ",") + "\u00a0%";
}

/**
 * Eingabe wie "1 350,00", "1350,00", "1350.00", "−12,5".
 * Gibt Cents zurück oder null.
 */
export function parseBetrag(raw) {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim();
  if (!s) return null;
  s = s.replace(/\s+/g, "").replace(/\u202f/g, "").replace(/\u00a0/g, "");
  s = s.replace(/€/g, "");
  s = s.replace(/−/g, "-");
  if (s.includes(",") && s.includes(".")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  const x = Number(s);
  if (!Number.isFinite(x)) return null;
  return cents(x);
}

export function gleicheCents(a, b, toleranz = 1) {
  if (a === null || b === null) return false;
  return Math.abs(a - b) <= toleranz;
}

/**
 * Zeile „Je kg …“ nach dem Einstand. Glatte Preise in 2 Nachkommastellen,
 * sonst 4, weil z. B. 1 353 / 1 800 nicht auf 0,75 € aufgeht.
 */
export function formatEinstandJeZeile({ einstand, menge, einheit, einstandJe }) {
  if (einstandJe == null || einheit === "Lieferung" || !menge) return "";
  const je = Number(einstandJe);
  const einst = Number(einstand);
  const glatt = Math.abs(Number(menge) * je - einst) < 0.005
    && Math.abs(je - Math.round(je * 100) / 100) < 1e-9;
  if (glatt) return `Je ${einheit}: ${formatEur(je, { withEuro: true })}`;
  return `Je ${einheit}: ${formatEur(einst, { withEuro: true })} ÷ ${formatEur(menge, { minDecimals: 0, maxDecimals: 0 })} ${einheit} = ${formatEur(je, { minDecimals: 4, maxDecimals: 4 })} €/${einheit}`;
}

