/**
 * Safe outbound fetch (design section 9, "Link preview"). The server sits inside
 * the home network, so a recipe link must never become a way to reach the
 * router, another machine at home or the server itself. Every fetch:
 *
 *  - accepts only http and https URLs;
 *  - resolves the host and refuses any address that is not public (private,
 *    loopback, link-local, unique-local, CGNAT, unspecified, multicast,
 *    reserved; IPv4 and IPv6, including IPv4 addresses embedded in IPv6);
 *  - connects to exactly the address it checked, so DNS cannot change its answer
 *    between the check and the connection;
 *  - follows at most three redirects by hand, checking every hop the same way;
 *  - gives up after 5 seconds in all (lookups, redirects and body included);
 *  - caps the body it reads and checks the content type.
 *
 * Tests swap the transport (DNS lookup and the single GET) with
 * `setFetchTransport`, so they never touch the network.
 */
import { lookup as dnsLookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { pipeline, Readable } from 'node:stream';
import zlib from 'node:zlib';

export const MAX_REDIRECTS = 3;
export const FETCH_TIMEOUT_MS = 5_000;

export type FetchFailure =
  | 'url' // not an http/https URL
  | 'address' // resolves to an address that is not public
  | 'dns' // the host does not resolve
  | 'redirects' // more than MAX_REDIRECTS, or a redirect without a usable Location
  | 'status' // a non-2xx answer
  | 'type' // a content type we do not accept
  | 'size' // larger than allowed
  | 'timeout'
  | 'network';

export class FetchRefused extends Error {
  readonly reason: FetchFailure;
  /** The HTTP status, when `reason` is 'status'. */
  readonly status?: number;
  constructor(reason: FetchFailure, message: string = reason, status?: number) {
    super(message);
    this.name = 'FetchRefused';
    this.reason = reason;
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// Addresses

/** An IPv4 address as four numbers, or null. */
function ipv4Parts(ip: string): number[] | null {
  if (isIP(ip) !== 4) return null;
  return ip.split('.').map(Number);
}

/** Is this IPv4 address reachable on the public internet? */
function isPublicIpv4([a = 0, b = 0, c = 0]: number[]): boolean {
  if (a === 0) return false; // 0.0.0.0/8 "this network", unspecified
  if (a === 10) return false; // 10/8 private
  if (a === 100 && b >= 64 && b <= 127) return false; // 100.64/10 CGNAT
  if (a === 127) return false; // loopback
  if (a === 169 && b === 254) return false; // link-local
  if (a === 172 && b >= 16 && b <= 31) return false; // 172.16/12 private
  if (a === 192 && b === 0 && c === 0) return false; // 192.0.0/24 IETF protocol assignments
  if (a === 192 && b === 0 && c === 2) return false; // TEST-NET-1
  if (a === 192 && b === 168) return false; // 192.168/16 private
  if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
  if (a === 198 && b === 51 && c === 100) return false; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return false; // TEST-NET-3
  if (a >= 224) return false; // multicast, reserved, broadcast
  return true;
}

/** An IPv6 address as eight 16-bit groups, or null. Zone ids (`%en0`) are dropped. */
function ipv6Groups(input: string): number[] | null {
  const ip = input.split('%')[0]!;
  if (isIP(ip) !== 6) return null;
  let head = ip;
  let tailV4: number[] = [];
  const lastColon = ip.lastIndexOf(':');
  const maybeV4 = ip.slice(lastColon + 1);
  if (maybeV4.includes('.')) {
    const v4 = ipv4Parts(maybeV4);
    if (!v4) return null;
    tailV4 = [(v4[0]! << 8) | v4[1]!, (v4[2]! << 8) | v4[3]!];
    // Keep a trailing "::"; drop a single trailing ":".
    head = ip.slice(0, lastColon + 1);
    if (!head.endsWith('::')) head = head.slice(0, -1);
  }
  const toGroups = (s: string) => (s === '' ? [] : s.split(':').map((g) => parseInt(g, 16)));
  let groups: number[];
  if (head.includes('::')) {
    const [left, right] = head.split('::') as [string, string];
    const l = toGroups(left);
    const r = [...toGroups(right), ...tailV4];
    groups = [...l, ...Array<number>(8 - l.length - r.length).fill(0), ...r];
  } else {
    groups = [...toGroups(head), ...tailV4];
  }
  return groups.length === 8 && groups.every((g) => g >= 0 && g <= 0xffff) ? groups : null;
}

function v4From(hi: number, lo: number): number[] {
  return [hi >> 8, hi & 0xff, lo >> 8, lo & 0xff];
}

function isPublicIpv6(g: number[]): boolean {
  const zeroUpTo = (n: number) => g.slice(0, n).every((x) => x === 0);
  // ::/128 unspecified, ::1 loopback, and the deprecated IPv4-compatible ::a.b.c.d
  if (zeroUpTo(6)) return g[6] === 0 && g[7]! <= 1 ? false : isPublicIpv4(v4From(g[6]!, g[7]!));
  // ::ffff:a.b.c.d IPv4-mapped
  if (zeroUpTo(5) && g[5] === 0xffff) return isPublicIpv4(v4From(g[6]!, g[7]!));
  // 64:ff9b::/96 NAT64: judge the IPv4 address inside
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    return isPublicIpv4(v4From(g[6]!, g[7]!));
  }
  // 2002::/16 6to4: judge the IPv4 address inside
  if (g[0] === 0x2002) return isPublicIpv4(v4From(g[1]!, g[2]!));
  if ((g[0]! & 0xfe00) === 0xfc00) return false; // fc00::/7 unique-local
  if ((g[0]! & 0xffc0) === 0xfe80) return false; // fe80::/10 link-local
  if ((g[0]! & 0xffc0) === 0xfec0) return false; // fec0::/10 site-local (deprecated)
  if ((g[0]! & 0xff00) === 0xff00) return false; // multicast
  if (g[0] === 0x100 && zeroUpTo(4)) return false; // 100::/64 discard
  if (g[0] === 0x2001 && g[1] === 0xdb8) return false; // documentation
  return true;
}

/** True only for an IP address on the public internet. Anything unparseable is refused. */
export function isPublicAddress(ip: string): boolean {
  const v4 = ipv4Parts(ip);
  if (v4) return isPublicIpv4(v4);
  const v6 = ipv6Groups(ip);
  if (v6) return isPublicIpv6(v6);
  return false;
}

// ---------------------------------------------------------------------------
// Transport (swappable in tests)

export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

export interface FetchTransport {
  /** Every address the host name resolves to. */
  lookup(hostname: string): Promise<ResolvedAddress[]>;
  /**
   * One GET of `url`, connecting to exactly `to` (already checked), without
   * following redirects. Should stop when `signal` aborts.
   */
  get(url: URL, to: ResolvedAddress, signal: AbortSignal): Promise<Response>;
}

const NULL_BODY_STATUS = new Set([204, 205, 304]);

/** The real single GET, over node:http(s). Exported for its own test. */
export function nodeGet(url: URL, to: ResolvedAddress, signal: AbortSignal): Promise<Response> {
  return new Promise((resolve, reject) => {
    // Pin the connection to the address we checked (no second DNS answer).
    const pinned: LookupFunction = (_host, options, cb) => {
      if (options.all) cb(null, [{ address: to.address, family: to.family }]);
      else cb(null, to.address, to.family);
    };
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.request(
      url,
      {
        method: 'GET',
        agent: false,
        lookup: pinned,
        signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; CrowdPleasers/1.0; recipe preview)',
          Accept: 'text/html,application/xhtml+xml,image/*;q=0.9,*/*;q=0.5',
          'Accept-Encoding': 'gzip, deflate, br',
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status < 200 || status > 599) {
          res.destroy();
          reject(new FetchRefused('network', `Unexpected status ${status}`));
          return;
        }
        const headers = new Headers();
        for (const [name, value] of Object.entries(res.headers)) {
          for (const one of [value ?? []].flat()) {
            try {
              headers.append(name, one);
            } catch {
              // A header value fetch would not accept; we do not need it.
            }
          }
        }
        let stream: Readable = res;
        const encoding = (res.headers['content-encoding'] ?? '').trim().toLowerCase();
        const decoder =
          encoding === 'gzip' || encoding === 'x-gzip'
            ? zlib.createGunzip()
            : encoding === 'deflate'
              ? zlib.createInflate()
              : encoding === 'br'
                ? zlib.createBrotliDecompress()
                : null;
        if (decoder) {
          stream = pipeline(res, decoder, () => {});
          headers.delete('content-encoding');
          headers.delete('content-length');
        }
        if (NULL_BODY_STATUS.has(status)) {
          res.resume();
          resolve(new Response(null, { status, headers }));
          return;
        }
        resolve(
          new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { status, headers }),
        );
      },
    );
    req.on('error', (e) => reject(new FetchRefused('network', e.message)));
    req.end();
  });
}

const defaultTransport: FetchTransport = {
  async lookup(hostname) {
    const all = await dnsLookup(hostname, { all: true, verbatim: true });
    return all.map((a) => ({ address: a.address, family: a.family === 6 ? 6 : 4 }));
  },
  get: nodeGet,
};

let transport: FetchTransport = defaultTransport;

/** Replace parts of the transport (tests); `null` restores the real one. */
export function setFetchTransport(t: Partial<FetchTransport> | null): void {
  transport = t ? { ...defaultTransport, ...t } : defaultTransport;
}

// ---------------------------------------------------------------------------
// The fetch

export interface SafeFetchOptions {
  /** Most bytes to read. */
  maxBytes: number;
  /** Over `maxBytes`: keep the first `maxBytes` (true), or refuse (false). */
  truncate?: boolean;
  /** Which content types (lower-cased, without parameters; '' when missing) to accept. */
  accept: (contentType: string) => boolean;
  timeoutMs?: number;
}

export interface SafeFetchResult {
  /** The final URL, after redirects. */
  url: URL;
  /** Lower-cased media type without parameters. */
  contentType: string;
  /** The `charset` parameter of the content type, if any. */
  charset: string | null;
  body: Uint8Array;
}

/** Parse and check a URL: http or https only. */
function checkUrl(raw: string | URL, base?: URL): URL {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    throw new FetchRefused('url', 'Not a URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new FetchRefused('url', `Refusing ${url.protocol} URLs`);
  }
  if (url.username || url.password) throw new FetchRefused('url', 'Refusing URLs with credentials');
  return url;
}

/** The address to connect to for `url`, after checking every address it has. */
async function resolveHost(url: URL): Promise<ResolvedAddress> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const literal = isIP(host);
  if (literal) {
    if (!isPublicAddress(host)) throw new FetchRefused('address', `Refusing address ${host}`);
    return { address: host, family: literal === 6 ? 6 : 4 };
  }
  let addresses: ResolvedAddress[];
  try {
    addresses = await transport.lookup(host);
  } catch {
    throw new FetchRefused('dns', `Could not resolve ${host}`);
  }
  if (addresses.length === 0) throw new FetchRefused('dns', `Could not resolve ${host}`);
  // Every answer must be public: a host that also points home is refused outright.
  const bad = addresses.find((a) => !isPublicAddress(a.address));
  if (bad) throw new FetchRefused('address', `${host} resolves to ${bad.address}`);
  return addresses[0]!;
}

async function readBody(res: Response, opts: SafeFetchOptions): Promise<Uint8Array> {
  const declared = Number(res.headers.get('content-length'));
  if (!opts.truncate && Number.isFinite(declared) && declared > opts.maxBytes) {
    await res.body?.cancel().catch(() => {});
    throw new FetchRefused('size', `Body is ${declared} bytes`);
  }
  if (!res.body) return new Uint8Array();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (total + value.byteLength > opts.maxBytes) {
      await reader.cancel().catch(() => {});
      if (!opts.truncate) throw new FetchRefused('size', `Body is over ${opts.maxBytes} bytes`);
      chunks.push(value.subarray(0, opts.maxBytes - total));
      total = opts.maxBytes;
      break;
    }
    chunks.push(value);
    total += value.byteLength;
  }
  const body = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    body.set(c, at);
    at += c.byteLength;
  }
  return body;
}

const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308]);

async function run(
  start: string,
  opts: SafeFetchOptions,
  signal: AbortSignal,
): Promise<SafeFetchResult> {
  let url = checkUrl(start);
  for (let hop = 0; ; hop++) {
    const to = await resolveHost(url);
    signal.throwIfAborted();
    let res: Response;
    try {
      res = await transport.get(url, to, signal);
    } catch (e) {
      if (e instanceof FetchRefused) throw e;
      if (signal.aborted) throw signal.reason;
      throw new FetchRefused('network', (e as Error).message);
    }
    if (REDIRECT_STATUS.has(res.status)) {
      await res.body?.cancel().catch(() => {});
      const location = res.headers.get('location');
      if (!location) throw new FetchRefused('redirects', 'Redirect without a Location');
      if (hop >= MAX_REDIRECTS) throw new FetchRefused('redirects', 'Too many redirects');
      url = checkUrl(location, url);
      continue;
    }
    if (res.status < 200 || res.status > 299) {
      await res.body?.cancel().catch(() => {});
      throw new FetchRefused('status', `HTTP ${res.status}`, res.status);
    }
    const [type = '', ...params] = (res.headers.get('content-type') ?? '').split(';');
    const contentType = type.trim().toLowerCase();
    if (!opts.accept(contentType)) {
      await res.body?.cancel().catch(() => {});
      throw new FetchRefused('type', `Refusing content type "${contentType}"`);
    }
    const charsetParam = params
      .map((p) => p.trim().split('='))
      .find(([k]) => k?.trim().toLowerCase() === 'charset');
    const charset = charsetParam?.[1]?.trim().replace(/^"|"$/g, '') || null;
    return { url, contentType, charset, body: await readBody(res, opts) };
  }
}

/**
 * GET a URL from the internet under the rules above. Throws `FetchRefused`
 * (or, for anything unexpected, another Error); callers that must never fail
 * catch everything.
 */
export async function safeFetch(url: string, opts: SafeFetchOptions): Promise<SafeFetchResult> {
  const controller = new AbortController();
  const timeout = new FetchRefused('timeout', 'Timed out');
  const timer = setTimeout(() => controller.abort(timeout), opts.timeoutMs ?? FETCH_TIMEOUT_MS);
  // Race the work against the clock, so a transport that ignores the signal
  // still cannot hold a request open past the timeout.
  const aborted = new Promise<never>((_, reject) => {
    controller.signal.addEventListener('abort', () => reject(controller.signal.reason), {
      once: true,
    });
  });
  const work = run(url, opts, controller.signal);
  work.catch(() => {});
  aborted.catch(() => {});
  try {
    return await Promise.race([work, aborted]);
  } finally {
    clearTimeout(timer);
    controller.abort(); // release anything still open
  }
}

/** Images for dish photos: image content types only, 10 MB at most. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/**
 * Raster image types only: SVG is a document that can point at other
 * resources, so it is refused like any other non-image.
 */
export function isAcceptedImageType(type: string): boolean {
  return type.startsWith('image/') && type !== 'image/svg+xml';
}

export function fetchImage(url: string, timeoutMs?: number): Promise<SafeFetchResult> {
  return safeFetch(url, { maxBytes: MAX_IMAGE_BYTES, accept: isAcceptedImageType, timeoutMs });
}
