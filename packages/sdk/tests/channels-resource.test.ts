// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { describe, it, expect, jest } from '@jest/globals';
import type { FetchClient } from '../src/_internal/fetch-client';
import { ChannelsResource } from '../src/resources/channels';

function mockClient(over: Record<string, unknown> = {}): FetchClient {
    return {
        post: jest.fn(async (_path: string, _body?: unknown) => ({ token: 't', expires_at: 'x' })),
        get: jest.fn(async (_path: string) => ({ id: 'd1', content: 'body' })),
        openEventStream: jest.fn((_path: string, _handlers: unknown) => ({ close: jest.fn() })),
        ...over,
    } as unknown as FetchClient;
}

describe('ChannelsResource (the channel ops)', () => {
    it('mint POSTs { party_ref } to /runtime/channels/mint', async () => {
        const post = jest.fn(async (..._args: unknown[]) => ({ token: 'tok', expires_at: '2026-01-01' }));
        const r = new ChannelsResource(mockClient({ post }));
        const out = await r.mint({ party_ref: 'a'.repeat(64) });
        expect(post).toHaveBeenCalledWith('/runtime/channels/mint', { party_ref: 'a'.repeat(64) }, { operationId: 'runtimeChannelsMint' });
        expect(out).toEqual({ token: 'tok', expires_at: '2026-01-01' });
    });

    it('fetch GETs the directive content (URL-encoded id)', async () => {
        const get = jest.fn(async (..._args: unknown[]) => ({ id: 'd/1', content: 'hola' }));
        const r = new ChannelsResource(mockClient({ get }));
        await r.fetch('d/1');
        expect(get).toHaveBeenCalledWith('/runtime/channels/directives/d%2F1/content', undefined, { operationId: 'runtimeChannelsFetch' });
    });

    it('markSending POSTs the claim\'s lease to the directive\'s sending route', async () => {
        const post = jest.fn(async (..._args: unknown[]) => ({ status: 'sending' }));
        const r = new ChannelsResource(mockClient({ post }));
        await r.markSending('d1', 'lease-1');
        expect(post).toHaveBeenCalledWith('/runtime/channels/directives/d1/sending', { lease_token: 'lease-1' }, { operationId: 'runtimeChannelsSending' });
    });

    it('providerStatus POSTs the provider\'s status by directive id', async () => {
        const post = jest.fn(async (..._args: unknown[]) => ({ status: 'sent' }));
        const r = new ChannelsResource(mockClient({ post }));
        await r.providerStatus('d1', { status: 'read', provider_message_id: 'wamid.x' });
        expect(post).toHaveBeenCalledWith('/runtime/channels/directives/d1/provider-status', { status: 'read', provider_message_id: 'wamid.x' }, { operationId: 'runtimeChannelsProviderStatus' });
    });

    it('listDirectives GETs the outbox with only the filters named', async () => {
        const get = jest.fn(async (..._args: unknown[]) => ({ directives: [] }));
        const r = new ChannelsResource(mockClient({ get }));
        await r.listDirectives({ status: 'unknown', limit: 20 });
        await r.listDirectives();
        expect(get).toHaveBeenNthCalledWith(1, '/runtime/channels/directives', { status: 'unknown', limit: '20' }, { operationId: 'runtimeChannelDirectivesList' });
        expect(get).toHaveBeenNthCalledWith(2, '/runtime/channels/directives', undefined, { operationId: 'runtimeChannelDirectivesList' });
    });

    it('report POSTs the send-result under the claim\'s lease', async () => {
        const post = jest.fn(async (..._args: unknown[]) => ({ status: 'sent' }));
        const r = new ChannelsResource(mockClient({ post }));
        await r.report('d1', 'lease-1', { status: 'accepted', provider_message_id: 'wamid.x', attested_by: 'channel_provider' });
        expect(post).toHaveBeenCalledWith(
            '/runtime/channels/directives/d1/send-result',
            { lease_token: 'lease-1', status: 'accepted', provider_message_id: 'wamid.x', attested_by: 'channel_provider' },
            { operationId: 'runtimeChannelsReport' },
        );
    });

    it('subscribe opens the SSE stream and fires onDirective only for channel.directive_created frames', () => {
        let captured: { onEvent: (e: unknown) => void } | undefined;
        const openEventStream = jest.fn((_path: string, handlers: { onEvent: (e: unknown) => void }, _options?: unknown) => {
            captured = handlers;
            return { close: jest.fn() };
        });
        const r = new ChannelsResource(mockClient({ openEventStream }));
        const seen: string[] = [];
        r.subscribe((e) => seen.push(e.directive_id));

        expect(openEventStream).toHaveBeenCalledWith('/runtime/channels/directives/stream', expect.anything(), expect.anything());
        captured!.onEvent({ event: 'conversation.turn_created', data: { directive_id: 'IGNORED' } }); // wrong event → ignored
        captured!.onEvent({ event: 'channel.directive_created', data: { directive_id: 'd1' } });
        captured!.onEvent({ event: 'channel.directive_created', data: '{"directive_id":"d2"}' }); // string data tolerated
        expect(seen).toEqual(['d1', 'd2']);
    });

    it('claimable GETs the credential\'s catch-up read', async () => {
        const get = jest.fn(async (..._args: unknown[]) => ({ directives: [] }));
        await new ChannelsResource(mockClient({ get })).claimable();
        expect(get).toHaveBeenCalledWith('/runtime/channels/directives/claimable', undefined, { operationId: 'runtimeChannelsClaimable' });
    });
});
