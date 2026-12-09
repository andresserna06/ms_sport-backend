import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../authentication/decorators/current-user.decorator';
import { AuthenticatedUserGuard } from '../../authentication/guards/authenticated-user.guard';
import type { AuthenticatedUser } from '../../authentication/interfaces/authenticated-user.interface';
import { IdParam } from '../../common/decorators/id-param.decorator';
import { idParamPipe } from '../../common/pipes/id-param.pipe';
import {
  ListBetsQueryDto,
  ListMyBetsQueryDto,
} from '../dtos/list-bets-query.dto';
import { PlaceBetDto } from '../dtos/place-bet.dto';
import { UpdateBetDto } from '../dtos/update-bet.dto';
import { BetsService } from '../services/bets.service';

// HU-GC-11. Permission per route is checked by the global RemotePermissionGuard;
// AuthenticatedUserGuard only identifies the fan who is calling.
// Static routes (mine, payment-methods) are declared before ':id'.
@Controller('bets')
export class BetsController {
  constructor(private readonly service: BetsService) {}

  // ---- Fan ----

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(AuthenticatedUserGuard)
  place(@CurrentUser() user: AuthenticatedUser, @Body() dto: PlaceBetDto) {
    return this.service.place(user, dto);
  }

  @Get('mine')
  @UseGuards(AuthenticatedUserGuard)
  findMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListMyBetsQueryDto,
  ) {
    return this.service.findMine(user, query.status);
  }

  @Get('mine/:id')
  @UseGuards(AuthenticatedUserGuard)
  findMineOne(
    @CurrentUser() user: AuthenticatedUser,
    @IdParam(idParamPipe()) id: number,
  ) {
    return this.service.findMineOne(user, id);
  }

  @Get('payment-methods')
  @UseGuards(AuthenticatedUserGuard)
  findMyPaymentMethods(@CurrentUser() user: AuthenticatedUser) {
    return this.service.findMyPaymentMethods(user);
  }

  // New checkout for a bet not paid yet.
  @Post(':id/payment')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthenticatedUserGuard)
  retryPayment(
    @CurrentUser() user: AuthenticatedUser,
    @IdParam(idParamPipe()) id: number,
  ) {
    return this.service.retryPayment(user, id);
  }

  @Patch(':id/cancel')
  @UseGuards(AuthenticatedUserGuard)
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @IdParam(idParamPipe()) id: number,
  ) {
    return this.service.cancel(user, id);
  }

  @Patch(':id')
  @UseGuards(AuthenticatedUserGuard)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @IdParam(idParamPipe()) id: number,
    @Body() dto: UpdateBetDto,
  ) {
    return this.service.update(user, id, dto);
  }

  // ---- Sports admin ----

  @Get()
  findAll(@Query() query: ListBetsQueryDto) {
    return this.service.findAll(query);
  }

  @Get(':id')
  findOne(@IdParam(idParamPipe()) id: number) {
    return this.service.findOne(id);
  }
}
