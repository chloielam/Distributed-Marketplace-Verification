import { TraceContextService } from './trace-context.service';

describe('TraceContextService', () => {
  it('stores and exposes trace state inside the active context', () => {
    const service = new TraceContextService();

    service.run({ traceId: 'trace-123', route: '/api/test' }, () => {
      expect(service.getTraceId()).toBe('trace-123');
      expect(service.getState()).toMatchObject({
        traceId: 'trace-123',
        route: '/api/test',
      });
    });
  });
});
