import { load } from "cheerio";

const EMAIL_RE = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
const PHONE_RE = /(?:\+\d{1,3}[\s.-]?)?\(?\d{2,4}\)?[\s.-]\d{3,4}[\s.-]\d{3,5}/g;
const IGNORE_EMAIL_RE = /(example\.com|sentry\.io|wixpress\.com|schema\.org|w3\.org|\.png$|\.jpg$|\.webp$)/i;

const TRACKERS = [
  { name: "Meta Pixel", re: /connect\.facebook\.net|fbq\s*\(/i },
  { name: "TikTok Pixel", re: /analytics\.tiktok\.com|ttq\.load/i },
  { name: "Google Analytics / GTM", re: /googletagmanager\.com|google-analytics\.com|gtag\s*\(/i },
  { name: "Hotjar", re: /static\.hotjar\.com/i },
  { name: "HubSpot", re: /js\.hs-scripts\.com|hs-analytics/i },
  { name: "LinkedIn Insight", re: /snap\.licdn\.com/i }
];

const CMPS = [
  { name: "Cookiebot", re: /consent\.cookiebot\.com|cookiebot/i },
  { name: "OneTrust", re: /cdn\.cookielaw\.org|onetrust/i },
  { name: "Iubenda", re: /cdn\.iubenda\.com|iubenda/i },
  { name: "CookieYes", re: /cdn-cookieyes\.com|cookieyes/i },
  { name: "Complianz", re: /complianz-gdpr|cmplz/i },
  { name: "Usercentrics", re: /usercentrics\.eu/i },
  { name: "Didomi", re: /sdk\.privacy-center\.org|didomi/i }
];

const OVERLAYS = [
  { name: "accessiBe", re: /acsbapp\.com|accessibe/i },
  { name: "UserWay", re: /cdn\.userway\.org|userway/i },
  { name: "AudioEye", re: /ws\.audioeye\.com|audioeye/i }
];

function normalizeUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  try {
    return new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
}

async function fetchHtml(url, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": "AgentForge-Compliance-Auditor/1.0 (+https://alexcruci.github.io/agentforge/)" },
      signal: ctrl.signal
    });
    const html = await res.text();
    return { ok: res.ok, status: res.status, finalUrl: res.url, html, fetchStatus: res.ok ? "ok" : "http_error" };
  } catch (err) {
    const isTimeout = err?.name === "AbortError" || /abort|timeout/i.test(err?.message || "");
    return { ok: false, status: 0, finalUrl: url, html: "", fetchStatus: isTimeout ? "timeout" : "network_error", error: err.message };
  } finally {
    clearTimeout(t);
  }
}

export async function auditComplianceLead(rawUrl, timeoutMs = 10000) {
  const checkedAt = new Date().toISOString();
  const parsed = normalizeUrl(rawUrl);
  if (!parsed) return { checkedAt, fetchStatus: "invalid_url", inputUrl: rawUrl, error: "Invalid URL", complianceRiskScore: 0 };

  const res = await fetchHtml(parsed.href, timeoutMs);
  if (!res.ok || !res.html) {
    return {
      checkedAt,
      fetchStatus: res.fetchStatus,
      url: parsed.href,
      hostname: parsed.hostname,
      httpStatus: res.status,
      error: res.error || `HTTP ${res.status}`,
      complianceRiskScore: 0
    };
  }

  const html = res.html;
  const $ = load(html);

  // 1. WCAG 2.2 & EAA Structural Checks
  const hasHtmlLang = Boolean(($("html").attr("lang") || "").trim());
  const hasTitle = Boolean($("title").first().text().trim());
  const hasMainLandmark = Boolean($('main, [role="main"]').length);
  const h1Count = $("h1").length;
  const hasViewportMeta = Boolean($('meta[name="viewport"]').length);
  const blocksZoom = /user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?/i.test($('meta[name="viewport"]').attr("content") || "");

  let imagesTotal = 0;
  let imagesMissingAlt = 0;
  $("img").each((_, el) => {
    imagesTotal++;
    const $el = $(el);
    const decorative = $el.attr("aria-hidden") === "true" || $el.attr("role") === "presentation";
    if (!decorative && $el.attr("alt") === undefined) imagesMissingAlt++;
  });

  let inputsUnlabeled = 0;
  $('input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]), select, textarea').each((_, el) => {
    const $el = $(el);
    const id = $el.attr("id");
    const hasFor = id ? $(`label[for="${id.replace(/"/g, '\\"')}"]`).length > 0 : false;
    const wrapped = $el.closest("label").length > 0;
    const hasAria = Boolean(($el.attr("aria-label") || "").trim() || ($el.attr("aria-labelledby") || "").trim());
    if (!hasFor && !wrapped && !hasAria) inputsUnlabeled++;
  });

  let emptyInteractive = 0;
  $("a[href], button").each((_, el) => {
    const $el = $(el);
    const txt = $el.text().trim();
    const aria = ($el.attr("aria-label") || $el.attr("title") || "").trim();
    const imgAlt = $el.find("img[alt]").attr("alt")?.trim() || "";
    if (!txt && !aria && !imgAlt) emptyInteractive++;
  });

  const detectedOverlays = OVERLAYS.filter((o) => o.re.test(html)).map((o) => o.name);

  // 2. GDPR / ePrivacy / Tracking Checks
  const detectedTrackers = TRACKERS.filter((tr) => tr.re.test(html)).map((tr) => tr.name);
  const detectedCmps = CMPS.filter((c) => c.re.test(html)).map((c) => c.name);
  const hasPrivacyLink = $("a[href]").toArray().some((a) => /privacy|datenschutz|rgpd|gdpr|cookie/i.test(`${$(a).attr("href")} ${$(a).text()}`));
  const hasAccessibilityStatement = $("a[href]").toArray().some((a) => /accessibility|accessibilit|barrierefrei/i.test(`${$(a).attr("href")} ${$(a).text()}`));
  const trackersWithoutCmp = detectedTrackers.length > 0 && detectedCmps.length === 0;

  // 3. Enriched Outreach Contacts
  const emails = new Set();
  $('a[href^="mailto:"]').each((_, el) => {
    const e = ($(el).attr("href") || "").replace(/^mailto:/i, "").split("?")[0].trim().toLowerCase();
    if (e && !IGNORE_EMAIL_RE.test(e)) emails.add(e);
  });
  for (const m of (html.match(EMAIL_RE) || [])) {
    const e = m.toLowerCase();
    if (!IGNORE_EMAIL_RE.test(e)) emails.add(e);
  }

  const phones = new Set();
  $('a[href^="tel:"]').each((_, el) => {
    const p = ($(el).attr("href") || "").replace(/^tel:/i, "").trim();
    if (p.length >= 7) phones.add(p);
  });
  if (phones.size === 0) {
    const bodyText = $("body").text();
    for (const m of (bodyText.match(PHONE_RE) || []).slice(0, 3)) {
      if (m.replace(/\D/g, "").length >= 8) phones.add(m.trim());
    }
  }

  const socials = {};
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") || "";
    if (!socials.linkedin && /linkedin\.com\/(company|in)\//i.test(href)) socials.linkedin = href;
    if (!socials.facebook && /facebook\.com\//i.test(href)) socials.facebook = href;
    if (!socials.instagram && /instagram\.com\//i.test(href)) socials.instagram = href;
    if (!socials.whatsapp && /(wa\.me\/|api\.whatsapp\.com)/i.test(href)) socials.whatsapp = href;
  });

  // 4. Compute 0-100 Compliance Risk Score (Higher = Better Sales Lead!)
  let risk = 0;
  const findings = [];
  if (!hasHtmlLang) { risk += 10; findings.push("missing html lang"); }
  if (!hasMainLandmark) { risk += 6; findings.push("no <main> landmark"); }
  if (h1Count === 0) { risk += 8; findings.push("missing H1"); }
  if (blocksZoom) { risk += 12; findings.push("blocks pinch-to-zoom (WCAG 1.4.4)"); }
  if (imagesMissingAlt > 0) { risk += Math.min(20, imagesMissingAlt * 4); findings.push(`${imagesMissingAlt} images missing alt`); }
  if (inputsUnlabeled > 0) { risk += Math.min(18, inputsUnlabeled * 6); findings.push(`${inputsUnlabeled} unlabeled form inputs`); }
  if (emptyInteractive > 0) { risk += Math.min(12, emptyInteractive * 3); findings.push(`${emptyInteractive} empty links/buttons`); }
  if (trackersWithoutCmp) { risk += 18; findings.push(`${detectedTrackers.join(", ")} loaded without visible Cookie CMP`); }
  if (!hasPrivacyLink) { risk += 10; findings.push("no visible privacy policy link"); }
  if (!hasAccessibilityStatement) { risk += 6; findings.push("no accessibility statement"); }
  const complianceRiskScore = Math.min(100, risk);

  const pitchSummary = findings.length
    ? `Compliance gaps detected (${complianceRiskScore}/100 risk): ${findings.slice(0, 4).join("; ")}.`
    : "No major automated WCAG/GDPR HTML issues detected on homepage.";

  return {
    checkedAt,
    fetchStatus: res.fetchStatus,
    url: res.finalUrl,
    hostname: parsed.hostname,
    httpStatus: res.status,
    isHttps: res.finalUrl.startsWith("https://"),
    complianceRiskScore,
    pitchSummary,
    hasHtmlLang,
    hasTitle,
    hasMainLandmark,
    h1Count,
    hasViewportMeta,
    blocksZoom,
    imagesTotal,
    imagesMissingAlt,
    inputsUnlabeled,
    emptyInteractive,
    detectedOverlays,
    detectedTrackers,
    detectedCmps,
    trackersWithoutCmp,
    hasPrivacyLink,
    hasAccessibilityStatement,
    emails: Array.from(emails).slice(0, 5),
    primaryEmail: Array.from(emails)[0] || null,
    phones: Array.from(phones).slice(0, 3),
    ...socials
  };
}

if (process.argv.includes("--local")) {
  const target = process.argv[process.argv.indexOf("--local") + 1] || "https://alexcruci.github.io/agentforge/";
  console.log(JSON.stringify(await auditComplianceLead(target, 10000), null, 2));
} else {
  const { Actor } = await import("apify");
  await Actor.init();
  const input = (await Actor.getInput()) || {};
  const urls = Array.isArray(input.urls) ? input.urls : [];
  const concurrency = Math.max(1, Math.min(20, Number(input.concurrency) || 5));
  const timeoutMs = Math.max(3000, Math.min(30000, (Number(input.timeoutSecs) || 10) * 1000));

  for (let i = 0; i < urls.length; i += concurrency) {
    const batch = urls.slice(i, i + concurrency);
    const results = await Promise.all(batch.map((u) => auditComplianceLead(u, timeoutMs)));
    await Actor.pushData(results);
  }
  await Actor.exit();
}
