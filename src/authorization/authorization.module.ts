import { Module } from '@nestjs/common';
import { HttpPermissionValidationClient } from './clients/http-permission-validation.client';
import { RemotePermissionGuard } from './guards/remote-permission.guard';
import { PERMISSION_VALIDATION_CLIENT } from './ports/permission-validation.client.port';

@Module({
  providers: [
    RemotePermissionGuard,
    {
      provide: PERMISSION_VALIDATION_CLIENT,
      useClass: HttpPermissionValidationClient,
    },
  ],
  exports: [PERMISSION_VALIDATION_CLIENT, RemotePermissionGuard],
})
export class AuthorizationModule {}
