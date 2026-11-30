import { readFile, writeFile } from "node:fs/promises";

const HOSTS = new Set([
  "www.find-tender.service.gov.uk",
  "www.contractsfinder.service.gov.uk",
]);

const PINNED = ["ocds-h6vhtk-07b757", "ocds-h6vhtk-07b94c", "ocds-h6vhtk-07b7e5"];

const PRIORITY = new Map([
  ["ocds-h6vhtk-07b757", 1],
  ["ocds-h6vhtk-07b94c", 2],
  ["ocds-h6vhtk-07b7e5", 3],
  ["ocds-h6vhtk-07c63c", 4],
]);

const PHRASES = [
  ["exhibition design", 22],
  ["exhibit design", 22],
  ["exhibition fit", 18],
  ["interpretation plan", 18],
  ["heritage interpretation", 18],
  ["interactive experience", 22],
  ["interactive installation", 22],
  ["interactive exhibit", 20],
  ["interactive display", 16],
  ["visitor experience", 20],
  ["visitor attraction", 16],
  ["digital experience", 18],
  ["experience design", 16],
  ["brand activation", 16],
  ["brand experience", 16],
  ["creative partner", 16],
  ["lead designer", 18],
  ["motion design", 16],
  ["projection mapping", 18],
  ["creative technology", 16],
  ["media server", 14],
  ["media wall", 16],
  ["led wall", 14],
  ["art installation", 16],
  ["installation art", 16],
  ["sound installation", 14],
  ["public art", 16],
  ["science centre", 14],
  ["science center", 14],
  ["discovery centre", 14],
  ["visitor centre", 12],
  ["visitor center", 12],
  ["festival production", 16],
  ["event production", 14],
  ["content production", 14],
  ["film project", 14],
  ["augmented reality", 14],
  ["mixed reality", 14],
  ["virtual reality", 12],
  ["unreal engine", 14],
  ["audio-visual", 16],
  ["audio visual", 16],
  ["audiovisual", 16],
  ["immersive", 18],
  ["experiential", 16],
  ["interpretation", 16],
  ["interpretive", 16],
  ["scenography", 16],
  ["exhibition", 14],
  ["planetarium", 14],
  ["festival", 14],
  ["museum", 8],
  ["gallery", 8],
  ["wayfinding", 8],
  ["gamification", 12],
  ["multimedia", 10],
].map(([phrase, weight]) => ({ phrase, weight }));

const NEGATIVES = [
  ["re-roof", 18],
  ["reroof", 18],
  ["roofing", 16],
  ["lift servicing", 18],
  ["lift maintenance", 18],
  ["grounds maintenance", 16],
  ["waste collection", 16],
  ["housing repair", 16],
  ["mechanical and electrical", 14],
  ["domiciliary", 18],
  ["external audit", 16],
  ["legal services", 16],
  ["scaffolding", 14],
  ["demolition", 14],
  ["asbestos", 14],
  ["cleaning", 14],
  ["laundry", 16],
  ["catering", 14],
  ["pharmacy", 16],
  ["clinical", 12],
  ["payroll", 14],
  ["recruitment", 12],
  ["public wifi", 16],
  ["wifi", 14],
  ["taxi", 16],
  ["highway", 12],
  ["pothole", 16],
  ["boiler", 12],
  ["plumbing", 12],
  ["repairs", 10],
  ["repair", 8],
  ["maintenance", 10],
  ["servicing", 10],
  ["roof", 10],
].map(([phrase, weight]) => ({ phrase, weight }));

const CPV = [
  ["7995", 14, true],
  ["39154", 12, true],
  ["9252", 8, false],
  ["923", 6, false],
  ["9211", 6, false],
];

const VALUE_MIN = 20_000;
const VALUE_MAX = 1_500_000;

function asRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function asArray(value) {
  return Array.isArray(value) ? value : [];
}
function asString(value) {
  return typeof value === "string" ? value.trim() : "";
}
function asNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function stamp(date) {
  return date.toISOString().slice(0, 19);
}
function stripHtml(value) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
function httpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

async function fetchJson(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || !HOSTS.has(parsed.hostname)) {
    throw new Error("Refused a feed outside Find a Tender and Contracts Finder.");
  }
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "Tenderism/1.0 (borabora studios; github.com/sjcvisuals/tenderism)",
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (response.status === 403 || response.status === 429) return { status: response.status, body: null };
  if (!response.ok) return { status: response.status, body: null };
  return { status: response.status, body: asRecord(await response.json()) };
}

async function walk(start, pages) {
  const releases = [];
  let url = start;
  const host = new URL(start).hostname;
  for (let page = 0; page < pages && url; page += 1) {
    const result = await fetchJson(url);
    if (result.status === 403 || result.status === 429) return { releases, rateLimited: true };
    if (!result.body) break;
    releases.push(...asArray(result.body.releases).map(asRecord));
    const next = asString(asRecord(result.body.links).next);
    if (!next) break;
    const nextUrl = new URL(next);
    if (nextUrl.hostname !== host || nextUrl.protocol !== "https:") break;
    url = nextUrl.toString();
    if (page < pages - 1) await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return { releases, rateLimited: false };
}

function stageOf(tags) {
  if (tags.some((tag) => /cancel/i.test(tag))) return null;
  if (tags.some((tag) => ["tender", "tenderUpdate", "tenderAmendment"].includes(tag))) return "tender";
  if (tags.some((tag) => tag.startsWith("planning"))) return "planning";
  return null;
}

function regionOf(release, tender) {
  const lines = [];
  const push = (address) => {
    const line = [asString(address.locality), asString(address.region), asString(address.countryName)]
      .filter(Boolean)
      .join(", ");
    if (line) lines.push(line);
  };
  for (const item of asArray(tender.items).map(asRecord)) {
    for (const address of asArray(item.deliveryAddresses).map(asRecord)) push(address);
  }
  for (const party of asArray(release.parties).map(asRecord)) push(asRecord(party.address));
  const unique = [...new Set(lines)];
  const uk = /united kingdom|\bengland\b|\bscotland\b|\bwales\b|northern ireland|\blondon\b/i;
  const noise = /british oversea|channel islands|isle of man|rest of the world|^europe$/i;
  const specific = unique.filter((line) => uk.test(line) && !noise.test(line));
  return (specific.length > 0 ? specific : unique.filter((line) => !noise.test(line))).slice(0, 2).join(" · ");
}

function cpvOf(tender) {
  const found = [];
  const push = (value) => {
    const record = asRecord(value);
    const id = asString(record.id);
    if (id) found.push(id.replace(/\s/g, ""));
  };
  push(tender.classification);
  for (const extra of asArray(tender.additionalClassifications)) push(extra);
  for (const item of asArray(tender.items).map(asRecord)) {
    push(item.classification);
    for (const extra of asArray(item.additionalClassifications)) push(extra);
  }
  return [...new Set(found)].slice(0, 8);
}

function officialUrl(source, release, tender) {
  for (const document of asArray(tender.documents).map(asRecord)) {
    if (asString(document.documentType) !== "tenderNotice") continue;
    const url = httpsUrl(asString(document.url));
    if (url) return url;
  }
  if (source === "find-a-tender") {
    const id = asString(release.id);
    if (/^\d+-\d{4}$/.test(id)) return `https://www.find-tender.service.gov.uk/Notice/${id}`;
  }
  const guid = asString(release.ocid).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (guid) return `https://www.contractsfinder.service.gov.uk/Notice/${guid[0]}`;
  return "";
}

function normalise(release, source) {
  const tags = asArray(release.tag).map((tag) => asString(tag)).filter(Boolean);
  const stage = stageOf(tags);
  if (!stage) return null;
  const tender = asRecord(release.tender);
  if (["cancelled", "complete", "unsuccessful"].includes(asString(tender.status).toLowerCase())) return null;
  const title = stripHtml(asString(tender.title)).slice(0, 300);
  const ocid = asString(release.ocid);
  if (!title || !ocid) return null;
  const period = asRecord(tender.tenderPeriod);
  const deadline = asString(period.endDate) || asString(tender.expressionOfInterestDeadline) || null;
  if (stage === "tender" && deadline) {
    const time = new Date(deadline).getTime();
    if (!Number.isNaN(time) && time < Date.now()) return null;
  }
  const lots = asArray(tender.lots)
    .map(asRecord)
    .map((lot) => ({
      title: stripHtml(asString(lot.title)).slice(0, 200),
      description: stripHtml(asString(lot.description)).slice(0, 700),
    }))
    .filter((lot) => lot.title || lot.description)
    .slice(0, 6);
  return {
    id: `${source === "find-a-tender" ? "fts" : "cf"}-${ocid}`,
    ocid,
    source,
    title,
    buyer: asString(asRecord(release.buyer).name) || "Buyer not named",
    description: stripHtml(asString(tender.description)).slice(0, 4000),
    value: asNumber(asRecord(tender.value).amount) ?? asNumber(asRecord(tender.value).amountGross),
    deadline,
    clarificationDeadline: asString(asRecord(tender.enquiryPeriod).endDate) || null,
    region: regionOf(release, tender),
    url: officialUrl(source, release, tender),
    stage,
    lots,
    cpv: cpvOf(tender),
    publishedAt: asString(release.date) || null,
  };
}

function boundary(phrase) {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
}
function consume(text, phrases) {
  const found = [];
  let working = text.toLowerCase();
  const ordered = [...phrases].sort((a, b) => b.phrase.length - a.phrase.length);
  for (const phrase of ordered) {
    const re = boundary(phrase.phrase);
    if (re.test(working)) {
      found.push(phrase);
      working = working.replace(new RegExp(re.source, "gi"), " ");
    }
  }
  return found;
}

function assess(notice) {
  const body = [notice.description, ...notice.lots.flatMap((lot) => [lot.title, lot.description])].join("\n");
  const titleHits = consume(notice.title, PHRASES);
  const bodyHits = consume(body, PHRASES).filter((hit) => !titleHits.some((item) => item.phrase === hit.phrase));
  const positives = [...titleHits, ...bodyHits];
  const negatives = consume(`${notice.title}\n${body}`, NEGATIVES);
  const strong = positives.some((hit) => hit.weight >= 14);
  let score = 0;
  if (positives.length > 0) score += strong ? 18 : 8;
  for (const hit of titleHits) score += hit.weight + 6;
  for (const hit of bodyHits) score += hit.weight;
  for (const [prefix, weight, alone] of CPV) {
    if (notice.cpv.some((code) => code.startsWith(prefix)) && (positives.length > 0 || alone)) score += weight;
  }
  let penalty = negatives.reduce((sum, hit) => sum + hit.weight, 0);
  if (negatives.length > 0 && strong) penalty = Math.min(penalty, 16);
  score -= penalty;
  score = Math.max(0, Math.min(96, Math.round(score)));
  let verdict = score >= 64 ? "go" : score >= 36 ? "review" : "no-go";
  const splitLots =
    notice.lots.some((lot) => /\bproduction\b/i.test(lot.title)) &&
    notice.lots.some((lot) => /cater|floris|furniture/i.test(lot.title));
  if (splitLots && verdict === "go") verdict = "review";
  if (notice.stage === "planning" && verdict === "go") verdict = "review";
  const paper = /\b(consultant|consultancy|advisory|evaluation)\b/i.test(notice.title) && !/design and build|fabrication|install/i.test(`${notice.title}\n${body}`);
  if (paper && verdict === "go") verdict = "review";
  const reasons = [];
  if (splitLots) reasons.push("The fit is the Production lot: lighting, audio, video and staging. Catering and floristry are other lots.");
  if (positives.length > 0) reasons.push(`Reads as studio work: ${positives.slice(0, 3).map((hit) => hit.phrase).join(", ")}.`);
  if (paper) reasons.push("The title reads as advice or a written plan. Confirm there is something to design and install.");
  if (notice.value != null && notice.value > VALUE_MAX) reasons.push("The published value is above the studio's usual band. Check whether it is a framework, not one job.");
  else if (notice.value != null && notice.value < VALUE_MIN) reasons.push("The published value sits under the studio's usual minimum.");
  if (reasons.length === 0) reasons.push("Little overlap with the experiences the studio builds.");
  return { score, verdict, reasons: reasons.slice(0, 3) };
}

function present(notice) {
  const assessment = assess(notice);
  return {
    id: notice.id,
    ocid: notice.ocid,
    source: notice.source,
    title: notice.title,
    buyer: notice.buyer,
    description: notice.description,
    value: notice.value,
    deadline: notice.deadline,
    clarificationDeadline: notice.clarificationDeadline,
    region: notice.region,
    url: notice.url,
    stage: notice.stage,
    lots: notice.lots.map(({ title, description }) => ({ title, description })),
    score: assessment.score,
    verdict: assessment.verdict,
    reasons: assessment.reasons,
    priority: PRIORITY.get(notice.ocid) ?? 0,
    publishedAt: notice.publishedAt,
  };
}

async function loadPrevious(path) {
  try {
    const parsed = JSON.parse(await readFile(path, "utf8"));
    return Array.isArray(parsed.notices) ? parsed.notices : [];
  } catch {
    return [];
  }
}

async function main() {
  const now = new Date();
  const ftsDays = Number(process.env.FTS_DAYS || 14);
  const ftsPages = Number(process.env.FTS_PAGES || 20);
  const cfDays = Number(process.env.CF_DAYS || 28);
  const cfPages = Number(process.env.CF_PAGES || 4);
  const ftsFrom = new Date(now.getTime() - ftsDays * 86_400_000);
  const cfFrom = new Date(now.getTime() - cfDays * 86_400_000);
  const ftsUrl = `https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages?updatedFrom=${stamp(ftsFrom)}&updatedTo=${stamp(now)}&limit=100`;
  const cfUrl = `https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search?publishedFrom=${stamp(cfFrom)}&stages=tender,planning&limit=100`;
  const [fts, cf] = await Promise.all([walk(ftsUrl, ftsPages), walk(cfUrl, cfPages)]);
  const pinned = [];
  for (const ocid of PINNED) {
    const result = await fetchJson(`https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages/${ocid}`);
    const release = asArray(result.body?.releases).map(asRecord).at(-1);
    if (release) pinned.push(release);
  }
  const fresh = new Map();
  for (const release of fts.releases) {
    const notice = normalise(release, "find-a-tender");
    if (notice) fresh.set(notice.id, notice);
  }
  for (const release of cf.releases) {
    const notice = normalise(release, "contracts-finder");
    if (notice) fresh.set(notice.id, notice);
  }
  for (const release of pinned) {
    const notice = normalise(release, "find-a-tender");
    if (notice) fresh.set(notice.id, notice);
  }
  const previous = await loadPrevious(new URL("../notices.json", import.meta.url));
  const kept = new Map();
  for (const item of previous) {
    if (!item?.id || !item.deadline) continue;
    if (new Date(item.deadline).getTime() < Date.now()) continue;
    kept.set(item.id, item);
  }
  for (const notice of fresh.values()) {
    const card = present(notice);
    const pinnedOpen = PINNED.includes(notice.ocid);
    if (!pinnedOpen && card.score < 36) {
      kept.delete(card.id);
      continue;
    }
    if (card.verdict === "no-go" && !pinnedOpen) {
      kept.delete(card.id);
      continue;
    }
    kept.set(card.id, card);
  }
  const notices = [...kept.values()].sort((a, b) => {
    if ((a.priority || 0) !== (b.priority || 0) && (a.priority && b.priority)) return a.priority - b.priority;
    const ad = a.deadline ? new Date(a.deadline).getTime() : Number.POSITIVE_INFINITY;
    const bd = b.deadline ? new Date(b.deadline).getTime() : Number.POSITIVE_INFINITY;
    return ad - bd;
  });
  const payload = {
    generatedAt: now.toISOString(),
    source: "Find a Tender and Contracts Finder",
    notices,
  };
  await writeFile(new URL("../notices.json", import.meta.url), `${JSON.stringify(payload, null, 2)}\n`);
  console.log(`Wrote ${notices.length} notices. Find a Tender releases ${fts.releases.length}, Contracts Finder ${cf.releases.length}.`);
  if (fts.rateLimited || cf.rateLimited) console.log("A feed asked us to slow down. The file still has what was read.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
