import { ListingServiceController } from './listing-service.controller';

describe('ListingServiceController', () => {
  it('returns service health information', () => {
    const controller = new ListingServiceController();

    expect(controller.health()).toEqual({
      ok: true,
      service: 'listing-service',
    });
  });
});
