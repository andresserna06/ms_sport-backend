import { Module } from '@nestjs/common';
import { AuthorizationModule } from '../authorization/authorization.module';
import { AuthenticatedUserGuard } from './guards/authenticated-user.guard';
import { TOKEN_VERIFIER } from './ports/token-verifier.port';
import { UnverifiedJwtClaimsReader } from './services/unverified-jwt-claims.reader';
import { RemoteTokenVerifier } from './services/remote-token-verifier.service';

// Identifies who the user is from the JWT issued by ms_security, without a
// shared secret: the token is validated by ms_security (permissions-validation)
// and only then its claims are read. Import it in the modules that need the
// current user (HTTP: AuthenticatedUserGuard + @CurrentUser(); WebSockets:
// TOKEN_VERIFIER + createWsAuthenticationMiddleware).
@Module({
  imports: [AuthorizationModule],
  providers: [
    UnverifiedJwtClaimsReader,
    AuthenticatedUserGuard,
    { provide: TOKEN_VERIFIER, useClass: RemoteTokenVerifier },
  ],
  // UnverifiedJwtClaimsReader is exported only because Nest instantiates
  // @UseGuards(AuthenticatedUserGuard) inside the consumer module, which then
  // needs the guard's dependencies. It does NOT check the signature: consumers
  // must not inject it; use AuthenticatedUserGuard (HTTP) or TOKEN_VERIFIER (WebSockets).
  exports: [UnverifiedJwtClaimsReader, AuthenticatedUserGuard, TOKEN_VERIFIER],
})
export class AuthenticationModule {}
