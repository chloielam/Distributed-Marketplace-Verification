import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import { TraceContextState } from './request-trace.types';

@Injectable()
export class TraceContextService {
  private readonly storage = new AsyncLocalStorage<TraceContextState>();

  run<T>(state: TraceContextState, callback: () => T): T {
    return this.storage.run(state, callback);
  }

  getState(): TraceContextState | undefined {
    return this.storage.getStore();
  }

  getTraceId(): string | undefined {
    return this.storage.getStore()?.traceId;
  }

  setRoute(route: string) {
    const state = this.storage.getStore();
    if (state) state.route = route;
  }

  setUserId(userId: string) {
    const state = this.storage.getStore();
    if (state) state.userId = userId;
  }

  setEventId(eventId: string) {
    const state = this.storage.getStore();
    if (state) state.eventId = eventId;
  }
}
