// SPDX-License-Identifier: MIT
// Copyright 2026 Nicolas Moreno
import type { components } from '../generated/runtime';

/** One request that ended, as the person who raised it is told. It holds no text: read the request for the rest. */
export type ApprovalNotice = components['schemas']['ApprovalNotice'];
export type ApprovalNoticeList = components['schemas']['ApprovalNoticeList'];
export type ApprovalNoticeSeen = components['schemas']['ApprovalNoticeSeen'];
