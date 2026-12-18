// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import { describe, it, expect, jest } from '@jest/globals';
import type { FetchClient } from '../src/_internal/fetch-client';
import { CredentialsResource } from '../src/resources/credentials';
import { Zarel } from '../src';
import { RUNTIME_OPERATIONS } from '../src/generated/unwrap-map';

describe('CredentialsResource (the credential catalogue)', () => {
    it('GETs the catalogue under its published operation', async () => {
        const get = jest.fn(async (..._args: unknown[]) => []);
        await new CredentialsResource({ get } as unknown as FetchClient).list();
        expect(get).toHaveBeenCalledWith('/runtime/credentials', undefined, { operationId: 'listCredentialSlots' });
    });

    it('is reached as client.runtime.credentials', () => {
        const client = new Zarel({ runtimeBaseUrl: 'https://acme.test/v1', maxRetries: 0 });
        expect(client.runtime.credentials).toBeInstanceOf(CredentialsResource);
    });
});

describe('CredentialsResource (the credential door)', () => {
    it('PUTs any kind\'s credential to the door, the body sent as the slot\'s fields name it', async () => {
        const put = jest.fn(async (..._args: unknown[]) => ({ service_name: 'primary', credential_masked: '••••1234' }));
        const credentials = new CredentialsResource({ put } as unknown as FetchClient);
        await credentials.put('llm_service', 'primary', { apiKey: 'sk-1234', baseURL: 'https://llm.example.com' });
        expect(put).toHaveBeenLastCalledWith(
            '/runtime/credentials/llm_service/primary',
            { apiKey: 'sk-1234', baseURL: 'https://llm.example.com' },
            { operationId: 'setCredential' },
        );
        await credentials.put('channel', 'support bot', { bot_token: '123:abc' });
        expect(put).toHaveBeenLastCalledWith('/runtime/credentials/channel/support%20bot', { bot_token: '123:abc' }, { operationId: 'setCredential' });
        await credentials.put('payment_service', 'cards', { api_key: 'sk_test', webhook_signing_secret: 'whsec' });
        expect(put).toHaveBeenLastCalledWith('/runtime/credentials/payment_service/cards', { api_key: 'sk_test', webhook_signing_secret: 'whsec' }, { operationId: 'setCredential' });
    });

    it('sends the AWS shape of a provider kind as is, the optional member included', async () => {
        const put = jest.fn(async (..._args: unknown[]) => null);
        const aws = { accessKeyId: 'AKIA', secretAccessKey: 'sk', region: 'us-east-1', sessionToken: 'tmp' };
        await new CredentialsResource({ put } as unknown as FetchClient).put('embedding_service', 'cold_storage', aws);
        expect(put).toHaveBeenCalledWith('/runtime/credentials/embedding_service/cold_storage', aws, { operationId: 'setCredential' });
    });

    it('encodes a name that needs it, never interpolates it raw', async () => {
        const put = jest.fn(async (..._args: unknown[]) => null);
        await new CredentialsResource({ put } as unknown as FetchClient).put('identity_upstream', 'a/b', { client_id: 'c', client_secret: 's' });
        expect(put.mock.calls[0]?.[0]).toBe('/runtime/credentials/identity_upstream/a%2Fb');
    });

    it('every verb names an operation the published document holds', () => {
        for (const id of ['listCredentialSlots', 'setCredential', 'deleteCredential']) expect(Object.keys(RUNTIME_OPERATIONS)).toContain(id);
    });

    it('DELETEs any kind\'s credential through the door', async () => {
        const del = jest.fn(async (..._args: unknown[]) => undefined);
        await new CredentialsResource({ del } as unknown as FetchClient).delete('mcp_server', 'crm');
        expect(del).toHaveBeenCalledWith('/runtime/credentials/mcp_server/crm', { operationId: 'deleteCredential' });
    });

    it('is the one writer: no per-kind credential resource offers a put or a delete', () => {
        const client = new Zarel({ runtimeBaseUrl: 'https://acme.test/v1', maxRetries: 0 });
        const perKind = [
            client.runtime.llm.credentials, client.runtime.embeddings.credentials, client.runtime.mcpServers.credentials,
            client.runtime.identity.upstreamCredentials, client.runtime.channelCredentials, client.runtime.payments.credentials,
        ] as unknown as Array<Record<string, unknown>>;
        for (const resource of perKind) {
            expect([resource.constructor.name, typeof resource['put'], typeof resource['delete']]).toEqual([resource.constructor.name, 'undefined', 'undefined']);
        }
    });
});
