import {
  Controller,
  Get,
  type INestApplication,
  Module,
  UseGuards,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthorizationModule } from '../../authorization/authorization.module';
import { Public } from '../../authorization/decorators/public.decorator';
import { RemotePermissionGuard } from '../../authorization/guards/remote-permission.guard';
import { PERMISSION_VALIDATION_CLIENT } from '../../authorization/ports/permission-validation.client.port';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { GlobalExceptionFilter } from '../../exception/global-exception.filter';
import { AuthenticationModule } from '../authentication.module';
import { CurrentUser } from '../decorators/current-user.decorator';
import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface';
import { AuthenticatedUserGuard } from './authenticated-user.guard';

// Controller that exists only inside this test (not a production endpoint):
// it reproduces how a consumer module (e.g. the chat) uses the guard.
@Controller('probe')
@UseGuards(AuthenticatedUserGuard)
class ProbeController {
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): AuthenticatedUser {
    return user;
  }

  @Public()
  @Get('public')
  publicRoute(@CurrentUser() user: AuthenticatedUser): AuthenticatedUser {
    return user;
  }
}

@Module({
  imports: [AuthenticationModule],
  controllers: [ProbeController],
})
class ProbeModule {}

const buildToken = (payload: object): string => {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
};

// Verifies the contract the guard relies on: the global RemotePermissionGuard
// runs first and validates the token with ms_security, so the claims are only
// read once ms_security accepted the token and the permission.
describe('AuthenticatedUserGuard with the global RemotePermissionGuard', () => {
  let app: INestApplication<App>;
  const permissionClient = { validate: jest.fn() };
  const token = buildToken({
    sub: '7',
    email: 'laura@example.com',
    name: 'Laura',
    roles: ['Hincha'],
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AuthorizationModule,
        ProbeModule,
      ],
      providers: [{ provide: APP_GUARD, useClass: RemotePermissionGuard }],
    })
      .overrideProvider(PERMISSION_VALIDATION_CLIENT)
      .useValue(permissionClient)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    permissionClient.validate.mockReset();
  });

  it('returns the user once ms_security accepted the token', async () => {
    permissionClient.validate.mockResolvedValue({ allowed: true });

    const response = await request(app.getHttpServer())
      .get('/probe/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body).toEqual({
      id: 7,
      email: 'laura@example.com',
      name: 'Laura',
      roles: ['Hincha'],
    });
    expect(permissionClient.validate).toHaveBeenCalledWith(`Bearer ${token}`, {
      url: '/probe/me',
      method: 'GET',
    });
  });

  it('stops with 401 when ms_security rejects the token or the session', async () => {
    permissionClient.validate.mockRejectedValue(
      new ApplicationException(ErrorCase.UNAUTHORIZED, 'No autorizado'),
    );

    const response = await request(app.getHttpServer())
      .get('/probe/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);

    expect(response.body).toMatchObject({ errorCase: 'UNAUTHORIZED' });
  });

  it('stops with 403 when the user has no permission', async () => {
    permissionClient.validate.mockResolvedValue({ allowed: false });

    const response = await request(app.getHttpServer())
      .get('/probe/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);

    expect(response.body).toMatchObject({ errorCase: 'FORBIDDEN' });
  });

  it('stops with 401 without calling ms_security when there is no token', async () => {
    await request(app.getHttpServer()).get('/probe/me').expect(401);

    expect(permissionClient.validate).not.toHaveBeenCalled();
  });

  it('fails as a programming error on a @Public() route', async () => {
    await request(app.getHttpServer())
      .get('/probe/public')
      .set('Authorization', `Bearer ${token}`)
      .expect(500);

    expect(permissionClient.validate).not.toHaveBeenCalled();
  });
});
