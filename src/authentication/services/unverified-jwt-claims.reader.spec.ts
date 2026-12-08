import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { UnverifiedJwtClaimsReader } from './unverified-jwt-claims.reader';

// Builds a token with the same shape as ms_security's (header.payload.signature).
// The signature is not checked by the reader, so any value works.
const buildToken = (payload: unknown): string => {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
};

const inOneHour = () => Math.floor(Date.now() / 1000) + 3600;

describe('UnverifiedJwtClaimsReader', () => {
  const reader = new UnverifiedJwtClaimsReader();

  const validPayload = () => ({
    sub: '7',
    email: 'laura@example.com',
    name: 'Laura Gómez',
    roles: ['Hincha'],
    exp: inOneHour(),
  });

  const expectUnauthorized = (token: string) => {
    let thrown: unknown;
    try {
      reader.read(token);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ApplicationException);
    expect(thrown).toMatchObject({ errorCase: ErrorCase.UNAUTHORIZED });
  };

  it('returns the user of a token issued by ms_security', () => {
    expect(reader.read(buildToken(validPayload()))).toEqual({
      id: 7,
      email: 'laura@example.com',
      name: 'Laura Gómez',
      roles: ['Hincha'],
    });
  });

  it('ignores roles that are not strings', () => {
    const user = reader.read(
      buildToken({ ...validPayload(), roles: ['Hincha', 3, null] }),
    );

    expect(user.roles).toEqual(['Hincha']);
  });

  it('uses empty values when optional claims are missing', () => {
    const user = reader.read(buildToken({ sub: '7' }));

    expect(user).toEqual({ id: 7, email: '', name: '', roles: [] });
  });

  it('rejects a token that is not a JWT', () => {
    expectUnauthorized('');
    expectUnauthorized('not-a-token');
    expectUnauthorized('a.b');
    expectUnauthorized('header..signature');
  });

  it('rejects a payload that is not JSON or not an object', () => {
    expectUnauthorized('header.%%%.signature');
    expectUnauthorized(buildToken([1, 2]));
    expectUnauthorized(buildToken('text'));
    expectUnauthorized(buildToken(null));
  });

  it('rejects a missing, non-numeric, zero or negative subject', () => {
    const { sub: _sub, ...withoutSub } = validPayload();
    expectUnauthorized(buildToken(withoutSub));
    expectUnauthorized(buildToken({ ...validPayload(), sub: 'abc' }));
    expectUnauthorized(buildToken({ ...validPayload(), sub: '0' }));
    expectUnauthorized(buildToken({ ...validPayload(), sub: '-3' }));
    expectUnauthorized(buildToken({ ...validPayload(), sub: '1.5' }));
    expectUnauthorized(buildToken({ ...validPayload(), sub: 7 }));
  });

  it('rejects an expired token', () => {
    expectUnauthorized(
      buildToken({
        ...validPayload(),
        exp: Math.floor(Date.now() / 1000) - 10,
      }),
    );
  });
});
