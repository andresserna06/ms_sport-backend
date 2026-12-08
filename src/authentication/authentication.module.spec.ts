import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AuthenticationModule } from './authentication.module';
import { AuthenticatedUserGuard } from './guards/authenticated-user.guard';
import { TOKEN_VERIFIER } from './ports/token-verifier.port';
import { RemoteTokenVerifier } from './services/remote-token-verifier.service';

describe('AuthenticationModule', () => {
  it('wires the token verifier and the guard for consumer modules', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AuthenticationModule,
      ],
    }).compile();

    expect(moduleRef.get(TOKEN_VERIFIER)).toBeInstanceOf(RemoteTokenVerifier);
    expect(moduleRef.get(AuthenticatedUserGuard)).toBeInstanceOf(
      AuthenticatedUserGuard,
    );

    await moduleRef.close();
  });
});
