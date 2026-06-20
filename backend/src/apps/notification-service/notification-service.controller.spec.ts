import { NotificationServiceController } from './notification-service.controller';

describe('NotificationServiceController', () => {
  it('returns queue-aware health information', async () => {
    const controller = new NotificationServiceController({
      isQueueReachable: jest.fn().mockResolvedValue(true),
    } as any);

    await expect(controller.health()).resolves.toEqual({
      ok: true,
      service: 'notification-service',
      queueReachable: true,
    });
  });
});
