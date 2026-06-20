import { ListingServiceController } from './listing-service.controller';

describe('ListingServiceController', () => {
  it('returns service health information', async () => {
    const controller = new ListingServiceController({
      isAuthServiceReachable: jest.fn().mockResolvedValue({
        mode: 'remote-auth-service',
        reachable: true,
      }),
    } as any);

    await expect(controller.health()).resolves.toEqual({
      ok: true,
      service: 'listing-service',
      auth: {
        mode: 'remote-auth-service',
        reachable: true,
      },
    });
  });
});
