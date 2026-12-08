import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import type { UnverifiedJwtClaimsReader } from './unverified-jwt-claims.reader';
import { RemoteTokenVerifier } from './remote-token-verifier.service';

describe('RemoteTokenVerifier', () => {
  const user = { id: 7, email: 'laura@example.com', name: 'Laura', roles: [] };
  const resource = { url: '/chat', method: 'GET' };

  const createVerifier = () => {
    const client = { validate: jest.fn() };
    const claimsReader = { read: jest.fn().mockReturnValue(user) };
    const verifier = new RemoteTokenVerifier(
      client,
      claimsReader as unknown as UnverifiedJwtClaimsReader,
    );
    return { verifier, client, claimsReader };
  };

  it('asks ms_security with the Bearer header and returns the user', async () => {
    const { verifier, client, claimsReader } = createVerifier();
    client.validate.mockResolvedValue({ allowed: true });

    await expect(verifier.verify(' abc.def.ghi ', resource)).resolves.toEqual(
      user,
    );
    expect(client.validate).toHaveBeenCalledWith(
      'Bearer abc.def.ghi',
      resource,
    );
    expect(claimsReader.read).toHaveBeenCalledWith('abc.def.ghi');
  });

  it('throws 403 when the user has no permission for the resource', async () => {
    const { verifier, client, claimsReader } = createVerifier();
    client.validate.mockResolvedValue({ allowed: false });

    await expect(
      verifier.verify('abc.def.ghi', resource),
    ).rejects.toMatchObject({ errorCase: ErrorCase.FORBIDDEN });
    expect(claimsReader.read).not.toHaveBeenCalled();
  });

  it('propagates 401 when ms_security rejects the token or the session', async () => {
    const { verifier, client, claimsReader } = createVerifier();
    client.validate.mockRejectedValue(
      new ApplicationException(ErrorCase.UNAUTHORIZED, 'No autorizado'),
    );

    await expect(
      verifier.verify('abc.def.ghi', resource),
    ).rejects.toMatchObject({ errorCase: ErrorCase.UNAUTHORIZED });
    expect(claimsReader.read).not.toHaveBeenCalled();
  });

  it('propagates 503 when ms_security is not available', async () => {
    const { verifier, client } = createVerifier();
    client.validate.mockRejectedValue(
      new ApplicationException(
        ErrorCase.SERVICE_UNAVAILABLE,
        'El servicio de autorización no está disponible',
      ),
    );

    await expect(
      verifier.verify('abc.def.ghi', resource),
    ).rejects.toMatchObject({ errorCase: ErrorCase.SERVICE_UNAVAILABLE });
  });

  it('rejects an empty token without calling ms_security', async () => {
    const { verifier, client } = createVerifier();

    await expect(verifier.verify('   ', resource)).rejects.toMatchObject({
      errorCase: ErrorCase.UNAUTHORIZED,
    });
    expect(client.validate).not.toHaveBeenCalled();
  });
});
