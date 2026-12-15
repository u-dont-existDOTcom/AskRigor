import { normalizeDoiIdentifier } from "@askrigor/sources";

import { evidenceDigest } from "./gemini-run-receipts.js";

export function sourceIdentifier(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const plain = value.trim();
  const doi = normalizeDoiIdentifier(plain);
  if (doi !== undefined) return `doi:${doi}`;
  const pmid = /^(?:PMID:?\s*)?([1-9]\d{0,15})$/iu.exec(plain)?.[1];
  if (pmid !== undefined) return `pmid:${pmid}`;
  const pmcid = /^(?:PMCID:?\s*)?(PMC[1-9]\d*)$/iu.exec(plain)?.[1];
  if (pmcid !== undefined) return `pmcid:${pmcid.toUpperCase()}`;
  if (/^NCT\d{8}$/iu.test(plain)) return `nct:${plain.toUpperCase()}`;
  const openAlex = /^(?:openalex:)?W(\d+)$/iu.exec(plain)?.[1];
  if (openAlex !== undefined) return `openalex:W${openAlex}`;
  const pii = /^pii:([a-z0-9-]+)$/iu.exec(plain)?.[1];
  if (pii !== undefined) return `pii:${pii.toUpperCase()}`;
  const comment = /^(?:youtube-comment:)([\w-]{1,180})$/u.exec(plain)?.[1];
  if (comment !== undefined) return `youtube-comment:${comment}`;
  const video = /^(?:youtube:)?([\w-]{11})$/u.exec(plain)?.[1];
  if (video !== undefined) return `youtube:${video}`;
  const europePmc = /^(?:europepmc:)?(MED|PMC|AGR|CBA|CTX|ETH|HIR|PAT|PPR|NBK):([\w.-]+)$/iu.exec(plain);
  return europePmc === null ? undefined : `europepmc:${europePmc[1]!.toUpperCase()}:${europePmc[2]}`;
}

export function sourceUrl(value: unknown): URL | undefined {
  if (typeof value !== "string" || value.length > 5_000) return undefined;
  const url = URL.parse(value);
  return url !== null && (url.protocol === "https:" || url.protocol === "http:") &&
    url.username === "" && url.password === "" ? url : undefined;
}

export function urlIdentifier(url: URL): string | undefined {
  if (url.port !== "") return undefined;
  const path = url.pathname;
  switch (url.hostname) {
    case "doi.org":
    case "www.doi.org":
    case "dx.doi.org":
      return sourceIdentifier(`https://${url.hostname}${path}`);
    case "pubmed.ncbi.nlm.nih.gov":
      return sourceIdentifier(/^\/([1-9]\d{0,15})\/?$/u.exec(path)?.[1]);
    case "pmc.ncbi.nlm.nih.gov":
    case "www.ncbi.nlm.nih.gov":
      return sourceIdentifier(/^\/(?:pmc\/)?articles\/(PMC[1-9]\d*)\/?$/iu.exec(path)?.[1]);
    case "clinicaltrials.gov":
    case "www.clinicaltrials.gov":
      return sourceIdentifier(/^\/(?:study|ct2\/show)\/(NCT\d{8})\/?$/iu.exec(path)?.[1]);
    case "europepmc.org":
    case "www.europepmc.org": {
      const match = /^\/article\/([A-Z]+)\/([\w.-]+)\/?$/iu.exec(path);
      if (match === null) return undefined;
      const [, source, id] = match;
      if (source?.toUpperCase() === "MED" || source?.toUpperCase() === "PMC") return sourceIdentifier(id);
      return sourceIdentifier(`${source}:${id}`);
    }
    case "openalex.org":
      return sourceIdentifier(/^\/(W\d+)\/?$/iu.exec(path)?.[1]);
    case "youtu.be":
    case "youtube.com":
    case "www.youtube.com":
    case "m.youtube.com": {
      const video = url.hostname === "youtu.be" ? /^\/([\w-]{11})\/?$/u.exec(path)?.[1]
        : path === "/watch" ? url.searchParams.get("v") : /^\/shorts\/([\w-]{11})\/?$/u.exec(path)?.[1];
      if (typeof video !== "string" || !/^[\w-]{11}$/u.test(video) || url.searchParams.getAll("v").length > 1) return undefined;
      const comment = url.searchParams.get("lc");
      // Comment URLs are matched only by their signed video/comment pair.
      return comment === null ? `youtube:${video}` : undefined;
    }
    default:
      return undefined;
  }
}

export const sourceUrlDigest = (url: URL): string => evidenceDigest(url.href);
