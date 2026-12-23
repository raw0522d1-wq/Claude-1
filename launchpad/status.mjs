// Prints where each app stands in App Store Connect: versions, review state, latest builds.
// Usage (in Actions): ASC_KEY_ID, ASC_ISSUER_ID, ASC_PRIVATE_KEY set; node launchpad/status.mjs
import { makeToken, normalizeKey } from "./asc.mjs";
import fs from "node:fs";

const token = makeToken({ keyId: process.env.ASC_KEY_ID.trim(), issuerId: process.env.ASC_ISSUER_ID.trim(), privateKey: normalizeKey(process.env.ASC_PRIVATE_KEY) });
const get = async (p) => {
  const r = await fetch(`https://api.appstoreconnect.apple.com${p}`, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${p} ${r.status} ${(j.errors || []).map((e) => e.detail).join("; ")}`);
  return j;
};
const lines = ["### App Store Connect status", ""];
const apps = await get("/v1/apps?fields[apps]=name,bundleId&limit=50");
for (const a of apps.data) {
  lines.push(`**${a.attributes.name}** (${a.attributes.bundleId})`);
  const v = await get(`/v1/apps/${a.id}/appStoreVersions?fields[appStoreVersions]=versionString,appStoreState,appVersionState,createdDate&limit=5`);
  for (const x of v.data) lines.push(`- version ${x.attributes.versionString}: ${x.attributes.appVersionState || x.attributes.appStoreState} (appStoreState ${x.attributes.appStoreState})`);
  const sub = await get(`/v1/apps/${a.id}/reviewSubmissions?fields[reviewSubmissions]=state,submittedDate&limit=5`).catch((e) => ({ data: [], err: e.message }));
  for (const s of sub.data) lines.push(`- review submission: ${s.attributes.state} (submitted ${s.attributes.submittedDate || "-"})`);
  const b = await get(`/v1/builds?filter[app]=${a.id}&sort=-uploadedDate&limit=3&fields[builds]=version,processingState,uploadedDate`);
  for (const x of b.data) lines.push(`- build ${x.attributes.version}: ${x.attributes.processingState}, uploaded ${x.attributes.uploadedDate}`);
  const pr = await get(`/v1/appPriceSchedules/${a.id}/manualPrices?filter[territory]=USA&include=appPricePoint&fields[appPricePoints]=customerPrice&fields[appPrices]=startDate,endDate,appPricePoint`).catch((e) => ({ data: [], err: e.message }));
  for (const x of pr.data) {
    const pt = (pr.included || []).find((i) => i.id === x.relationships?.appPricePoint?.data?.id);
    lines.push(`- price (USA): $${pt ? pt.attributes.customerPrice : "?"} from ${x.attributes.startDate || "start"} to ${x.attributes.endDate || "now on"}`);
  }
  if (!pr.data.length) lines.push(`- price (USA): none found ${pr.err || ""}`);
  lines.push("");
}
console.log(lines.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
