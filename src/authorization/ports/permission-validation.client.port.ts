export const PERMISSION_VALIDATION_CLIENT = Symbol(
  'PERMISSION_VALIDATION_CLIENT',
);

export interface PermissionValidationRequest {
  url: string;
  method: string;
}

export interface PermissionValidationResponse {
  allowed: boolean;
}

export interface PermissionValidationClient {
  validate(
    authorizationHeader: string,
    request: PermissionValidationRequest,
  ): Promise<PermissionValidationResponse>;
}
