import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import {
  DuplicateRecordError,
  MissingReferenceError,
  RecordInUseError,
} from '../../common/persistence/database-errors';
import { FansService } from '../../fans/services/fans.service';
import { FanPaymentMethodsService } from '../../fan-payment-methods/services/fan-payment-methods.service';
import { MatchesService } from '../../matches/matches.service';
import { PaymentMethodType } from '../../payment-methods/entities/payment-method-type.enum';
import { PaymentMethodsService } from '../../payment-methods/services/payment-methods.service';
import { SeatingZonesService } from '../../seating-zones/services/seating-zones.service';
import type { PaymentGateway } from '../../payments/ports/payment-gateway.port';
import { Ticket } from '../entities/ticket.entity';
import { TicketStatus } from '../entities/ticket-status.enum';
import { TicketMapper } from '../mappers/ticket.mapper';
import type { TicketRepository } from '../repositories/ticket.repository';
import { TicketsService } from './tickets.service';

const dto = { fanId: 1, matchId: 1, seatingZoneId: 1, fanPaymentMethodId: 10 };

describe('TicketsService', () => {
  let repository: jest.Mocked<TicketRepository>;
  let service: TicketsService;
  let fansService: { findOne: jest.Mock };
  let matchesService: { findOne: jest.Mock };
  let seatingZonesService: { findOne: jest.Mock };
  let fanPaymentMethodsService: { findOne: jest.Mock };
  let paymentMethodsService: { findOne: jest.Mock };
  let paymentGateway: jest.Mocked<PaymentGateway>;
  let configService: { get: jest.Mock };

  beforeEach(() => {
    repository = {
      findAll: jest.fn().mockResolvedValue([]),
      findByFanId: jest.fn().mockResolvedValue([]),
      findByMatchId: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      findByPaymentReference: jest.fn().mockResolvedValue(null),
      countOccupiedByMatchAndSeatingZone: jest.fn().mockResolvedValue(0),
      save: jest.fn(async (entity: Ticket) =>
        Object.assign(entity, {
          id: entity.id ?? 1,
          purchasedAt: entity.purchasedAt ?? new Date('2027-01-01T10:00:00.000Z'),
        }),
      ),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    fansService = { findOne: jest.fn().mockResolvedValue({ id: 1, active: true }) };
    matchesService = {
      findOne: jest.fn().mockResolvedValue({ id: 1, venueId: 7, status: 'SCHEDULED', ticketSalesEnabled: true }),
    };
    seatingZonesService = {
      findOne: jest.fn().mockResolvedValue({ id: 1, venueId: 7, capacity: 2, active: true, price: 55.5 }),
    };
    fanPaymentMethodsService = {
      findOne: jest.fn().mockResolvedValue({ id: 10, fanId: 1, paymentMethodId: 99, active: true }),
    };
    paymentMethodsService = {
      findOne: jest.fn().mockResolvedValue({ id: 99, type: PaymentMethodType.CARD }),
    };
    paymentGateway = {
      initiatePayment: jest.fn().mockResolvedValue({
        gateway: 'fake',
        reference: 'fake-ticket-1',
        status: 'PENDING',
        checkoutUrl: 'https://fake.local/checkout/fake-ticket-1',
      }),
    };
    configService = { get: jest.fn().mockReturnValue('15') };

    service = new TicketsService(
      repository,
      paymentGateway,
      new TicketMapper(),
      fansService as unknown as FansService,
      matchesService as unknown as MatchesService,
      seatingZonesService as unknown as SeatingZonesService,
      fanPaymentMethodsService as unknown as FanPaymentMethodsService,
      paymentMethodsService as unknown as PaymentMethodsService,
      configService as any,
    );
  });

  it('creates a pending ticket and returns payment info', async () => {
    const result = await service.create(dto);

    expect(result.ticket).toMatchObject({
      id: 1,
      fanId: 1,
      matchId: 1,
      seatingZoneId: 1,
      fanPaymentMethodId: 10,
      price: 55.5,
      status: TicketStatus.PENDING,
      paymentReference: 'fake-ticket-1',
    });
    expect(result.payment.status).toBe('PENDING');
    expect(repository.save).toHaveBeenCalled();
    expect(paymentGateway.initiatePayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 55.5, paymentMethodType: PaymentMethodType.CARD }));
  });

  it('marks ticket as failed when gateway initiation fails', async () => {
    paymentGateway.initiatePayment.mockResolvedValue({
      gateway: 'fake',
      reference: 'fake-ticket-1',
      status: 'FAILED',
    });

    const result = await service.create(dto);

    expect(result.ticket.status).toBe(TicketStatus.FAILED);
    expect(result.payment.status).toBe('FAILED');
  });

  it('rejects PSE with INVALID_OPERATION', async () => {
    paymentMethodsService.findOne.mockResolvedValue({ id: 99, type: PaymentMethodType.PSE });

    await expect(service.create(dto)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('rejects purchase when match sales are disabled', async () => {
    matchesService.findOne.mockResolvedValue({ id: 1, venueId: 7, status: 'SCHEDULED', ticketSalesEnabled: false });

    await expect(service.create(dto)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('rejects purchase when seating zone is inactive', async () => {
    seatingZonesService.findOne.mockResolvedValue({ id: 1, venueId: 7, capacity: 2, active: false, price: 55.5 });

    await expect(service.create(dto)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('rejects purchase when seating zone belongs to another venue', async () => {
    seatingZonesService.findOne.mockResolvedValue({ id: 1, venueId: 8, capacity: 2, active: true, price: 55.5 });

    await expect(service.create(dto)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('rejects purchase when there is no capacity left', async () => {
    repository.countOccupiedByMatchAndSeatingZone.mockResolvedValue(2);

    await expect(service.create(dto)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('skips capacity count when zone has no capacity', async () => {
    seatingZonesService.findOne.mockResolvedValue({ id: 1, venueId: 7, capacity: null, active: true, price: 55.5 });

    await expect(service.create(dto)).resolves.toMatchObject({ ticket: { id: 1 } });
    expect(repository.countOccupiedByMatchAndSeatingZone).not.toHaveBeenCalled();
  });

  it('rejects inactive fan', async () => {
    fansService.findOne.mockResolvedValue({ id: 1, active: false });

    await expect(service.create(dto)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('rejects fan payment method that does not belong to fan', async () => {
    fanPaymentMethodsService.findOne.mockResolvedValue({ id: 10, fanId: 2, paymentMethodId: 99, active: true });

    await expect(service.create(dto)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('rejects inactive fan payment method', async () => {
    fanPaymentMethodsService.findOne.mockResolvedValue({ id: 10, fanId: 1, paymentMethodId: 99, active: false });

    await expect(service.create(dto)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('blocks delete for paid tickets', async () => {
    repository.findById.mockResolvedValue(Object.assign(new Ticket(), { id: 1, status: TicketStatus.PAID }));

    await expect(service.remove(1)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
    expect(repository.remove).not.toHaveBeenCalled();
  });

  it('blocks delete for pending tickets', async () => {
    repository.findById.mockResolvedValue(Object.assign(new Ticket(), { id: 1, status: TicketStatus.PENDING }));

    await expect(service.remove(1)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('maps duplicate errors on save', async () => {
    repository.save.mockRejectedValueOnce(new DuplicateRecordError());

    await expect(service.create(dto)).rejects.toMatchObject({ errorCase: ErrorCase.ALREADY_EXISTS });
  });

  it('answers 404 when a referenced record does not exist', async () => {
    repository.findById.mockResolvedValue(null);

    await expect(service.findOne(99)).rejects.toMatchObject({ errorCase: ErrorCase.NOT_FOUND });
  });

  it('maps missing references to 404 on save', async () => {
    repository.save.mockRejectedValueOnce(new MissingReferenceError('la localidad', 'FK_tickets_seating_zone'));

    await expect(service.create(dto)).rejects.toMatchObject({ errorCase: ErrorCase.NOT_FOUND, message: 'No existe la localidad' });
  });

  it('maps in-use references to 409 on delete', async () => {
    repository.findById.mockResolvedValue(Object.assign(new Ticket(), { id: 1, status: TicketStatus.FAILED }));
    repository.remove.mockRejectedValue(new RecordInUseError());

    await expect(service.remove(1)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });
});
