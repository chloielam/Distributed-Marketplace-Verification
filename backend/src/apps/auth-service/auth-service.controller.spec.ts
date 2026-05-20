import { AuthServiceController } from './auth-service.controller';

describe('AuthServiceController', () => {
  it('returns service health information', () => {
    const controller = new AuthServiceController();

    expect(controller.health()).toEqual({
      ok: true,
      service: 'auth-service',
    });
  });
});
