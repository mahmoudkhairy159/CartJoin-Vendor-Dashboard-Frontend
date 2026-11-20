import { Injectable, inject } from '@angular/core';
import { offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import type { ServiceCaseResponseIntent } from '@domain/enums/service-case-response-intent';
import type { ServiceCaseStatus } from '@domain/enums/service-case-status';
import {
  CaseCommand,
  CaseEvent,
  OperationsPage,
  OperationsSummary,
  QueueItem,
  QueueKey,
  ServiceCase,
  ServicePolicy,
} from './operations.models';

export interface PolicyAcceptance {
  id: number;
  policy_id: number;
  accepted_at: string;
}
export interface CurrentPolicy {
  policy: ServicePolicy | null;
  acceptance: PolicyAcceptance | null;
}

@Injectable({ providedIn: 'root' })
export class OperationsApiService extends CrudApiService<ServiceCase> {
  private readonly base = 'marketplace-operations';
  constructor() {
    super(inject(ApiClient), 'marketplace-operations/cases');
  }
  summary() {
    return this.api.get<OperationsSummary>(`${this.base}/summary`);
  }
  currentPolicy() {
    return this.api.get<CurrentPolicy>(`${this.base}/policies/current`);
  }
  policies() {
    return this.api.get<ServicePolicy[]>(`${this.base}/policies`);
  }
  accept(policy: ServicePolicy) {
    return this.api.post<PolicyAcceptance>(`${this.base}/policies/accept`, {
      policy_id: policy.id,
      policy_hash: policy.policy_hash,
    });
  }
  cases(page = 1, status?: ServiceCaseStatus, search = '', perPage = 15) {
    return this.api.get<OperationsPage<ServiceCase>>(`${this.base}/cases`, {
      params: {
        ...offsetPageParams(page, perPage),
        ...(status ? { case_status: status } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      },
    });
  }
  detail(id: number) {
    return this.api.get<ServiceCase>(`${this.base}/cases/${id}`);
  }
  events(id: number, beforeId: number) {
    return this.api.get<{ items: CaseEvent[]; next_before_id: number | null }>(
      `${this.base}/cases/${id}/events`,
      { params: { before_id: beforeId } },
    );
  }
  respond(id: number, command: CaseCommand & { intent: ServiceCaseResponseIntent }) {
    return this.api.post<ServiceCase>(`${this.base}/cases/${id}/responses`, command);
  }
  queue(key: QueueKey, page = 1, perPage = 15) {
    return this.api.get<OperationsPage<QueueItem>>(`${this.base}/queues/${key}`, {
      params: offsetPageParams(page, perPage),
    });
  }
}
