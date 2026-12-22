# Website Accessibility (WCAG/ADA) & GDPR Cookie Checker

Bulk-scan business websites for **WCAG 2.2 / ADA / European Accessibility Act (EAA)** violations and **GDPR tracking pixels firing without a visible Cookie Consent Banner (CMP)** — and automatically enrich every lead with **emails, phone numbers, social links, a 0–100 Compliance Risk Score, and a ready-to-use `pitchSummary`**.

Built in fast **HTTP + Cheerio** (zero Playwright bloat) for **web agencies, accessibility consultants, GDPR advisors, and Clay / n8n / Make.com pipelines**.

## What It Checks Per Website
- **WCAG 2.2 / ADA / EAA Signals:** Missing `<html lang>`, missing `<title>`, missing `<main>` landmark, missing `<h1>`, count of `<img>` missing `alt` attributes, unlabeled form inputs, empty icon-only links/buttons, zoom-blocking viewports, and accessibility overlays (`accessiBe`, `UserWay`, `AudioEye`).
- **GDPR / Tracking Signals:** Detects `Meta Pixel`, `TikTok Pixel`, `Google Analytics/GTM`, `Hotjar`, `HubSpot`, `LinkedIn Insight` vs. Cookie CMPs (`Cookiebot`, `OneTrust`, `Iubenda`, `CookieYes`, `Complianz`, `Usercentrics`, `Didomi`) + privacy/accessibility links.
- **Outreach Contacts:** `primaryEmail`, `emails`, `phones`, `linkedin`, `facebook`, `instagram`, `whatsapp`, `complianceRiskScore` (0–100), and `pitchSummary`.

## Example Input
```json
{
  "urls": [
    "https://example-agency-client.com",
    "https://local-clinic-example.eu"
  ],
  "concurrency": 5,
  "timeoutSecs": 10
}
```

## Example Output
```json
{
  "url": "https://example-agency-client.com/",
  "isHttps": true,
  "complianceRiskScore": 64,
  "pitchSummary": "Compliance gaps detected (64/100 risk): 11 images missing alt; 3 unlabeled form inputs; Meta Pixel loaded without visible Cookie CMP.",
  "imagesMissingAlt": 11,
  "inputsUnlabeled": 3,
  "detectedTrackers": ["Meta Pixel", "Google Analytics / GTM"],
  "detectedCmps": [],
  "trackersWithoutCmp": true,
  "primaryEmail": "hello@example-agency-client.com"
}
```

## Ideal Workflow (Google Maps Scraper → Compliance Leads)
1. Scrape local clinics, e-commerce sites, or B2B firms using **Google Maps Scraper**.
2. Pipe the `website` column into this Actor via **n8n, Make.com, or Clay**.
3. Filter for `complianceRiskScore >= 40` and send personalized outreach citing the exact `pitchSummary`.

## More B2B Lead & Audit Actors by AgentForge
- [Shopify App Detector & Store Email Scraper](https://apify.com/agent-forge/shopify-ecommerce-app-cro-auditor)
- [EU Impressum, VAT Number & Company Email Scraper](https://apify.com/agent-forge/eu-impressum-legal-contact-finder)
- [Website Tech Stack, Booking & Contact Email Enricher](https://apify.com/agent-forge/local-biz-conversion-enricher)
- [llms.txt, AI Crawler (GPTBot/Claude) & Schema Checker](https://apify.com/agent-forge/geo-llms-txt-bulk-auditor)
- [Free WCAG 2.2 Contrast & Tailwind Fixer](https://alexcruci.github.io/agentforge/tools/wcag-contrast-checker.html)
