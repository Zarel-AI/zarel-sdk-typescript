// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { ZarelAPIError, ZarelError, ZarelTimeoutError } from '../errors';

/** Where an environment stands: it is born `requested`; its key is usable once it is `active`. */
export type EnvironmentState = 'requested' | 'provisioning' | 'active' | 'suspended' | 'failed';

/** What the status resource of an environment answers (`GET {status_url}`): the environment and its state. */
export interface EnvironmentStatus {
    readonly id: number;
    readonly state: EnvironmentState;
    readonly tenant_name: string;
    readonly requested_at?: string;
}

/** Thrown by {@link waitUntilActive} when the environment ended `failed`: it will never be active, and its first key never opens. */
export class ZarelEnvironmentFailedError extends ZarelError {
    readonly environmentId: number;

    constructor(environmentId: number) {
        super('The environment failed to provision');
        this.name = 'ZarelEnvironmentFailedError';
        this.environmentId = environmentId;
    }
}

export interface WaitUntilActiveOptions {
    /** The origin the status URL is relative to, when the accept route answered it as a path (`Location: /public/environments/7`). */
    readonly baseUrl?: string;
    /** What the status resource requires of its reader (the credential the accept route was called with). */
    readonly headers?: Readonly<Record<string, string>>;
    /** How long to wait for `active` before a {@link ZarelTimeoutError}. Default 2 minutes. */
    readonly timeoutMs?: number;
    /** The first pause between reads; each pause doubles up to `maxDelayMs`. Defaults 250 ms and 2 s. */
    readonly initialDelayMs?: number;
    readonly maxDelayMs?: number;
    /** The transport and the clock, replaced by a test. */
    readonly fetch?: typeof fetch;
    readonly sleep?: (ms: number) => Promise<void>;
    readonly now?: () => number;
}

const STATES: ReadonlySet<string> = new Set<EnvironmentState>(['requested', 'provisioning', 'active', 'suspended', 'failed']);

function statusOf(body: unknown): EnvironmentStatus | undefined {
    const data = typeof body === 'object' && body !== null ? (body as { data?: unknown }).data : undefined;
    if (typeof data !== 'object' || data === null) return undefined;
    const { id, state, tenant_name, requested_at } = data as Record<string, unknown>;
    if (typeof id !== 'number' || typeof state !== 'string' || !STATES.has(state) || typeof tenant_name !== 'string') return undefined;
    return { id, state: state as EnvironmentState, tenant_name, ...(typeof requested_at === 'string' ? { requested_at } : {}) };
}

/**
 * The environment's status once it is `active`, the state in which its first API key opens: the status resource
 * is read at `statusUrl` (the `Location` of the accept route's `202`) with a pause that doubles from
 * `initialDelayMs` to `maxDelayMs`. Rejects with {@link ZarelEnvironmentFailedError} when the environment ended
 * `failed`, with {@link ZarelTimeoutError} when `timeoutMs` passed first (the environment goes on, and the status
 * is read later), and with {@link ZarelAPIError} when the resource refuses the reader (4xx other than a retried
 * 408/425/429). A 5xx or a network failure is read again until the deadline.
 */
export async function waitUntilActive(statusUrl: string, options: WaitUntilActiveOptions = {}): Promise<EnvironmentStatus> {
    const {
        timeoutMs = 120_000,
        initialDelayMs = 250,
        maxDelayMs = 2_000,
        headers = {},
        fetch: send = fetch,
        sleep = async (ms: number): Promise<void> => { await new Promise<void>((resolve) => setTimeout(resolve, ms)); },
        now = Date.now,
    } = options;
    const url = options.baseUrl === undefined ? statusUrl : new URL(statusUrl, options.baseUrl).toString();
    const deadline = now() + timeoutMs;
    let delay = initialDelayMs;
    for (;;) {
        let response: Response | undefined;
        try {
            response = await send(url, { method: 'GET', headers: { Accept: 'application/json', ...headers } });
        } catch {
            response = undefined;
        }
        if (response !== undefined && response.ok) {
            const status = statusOf(await response.json().catch(() => undefined));
            if (status === undefined) throw new ZarelError('The environment status could not be read');
            if (status.state === 'active') return status;
            if (status.state === 'failed') throw new ZarelEnvironmentFailedError(status.id);
        } else if (response !== undefined && response.status < 500 && ![408, 425, 429].includes(response.status)) {
            throw new ZarelAPIError(response.status, 'environment_status', 'environment_status_refused', `HTTP ${response.status}`);
        }
        if (now() + delay >= deadline) throw new ZarelTimeoutError(timeoutMs);
        await sleep(delay);
        delay = Math.min(delay * 2, maxDelayMs);
    }
}
