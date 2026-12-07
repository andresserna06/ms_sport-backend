import { ApplicationException } from '../exception/application.exception';
import { ErrorCase } from '../exception/error-case.enum';
import { MatchStatus } from './entities/match.entity';
import { MatchesService } from './matches.service';

describe('MatchesService', () => {
  let service: MatchesService;
  let matchesRepository: any;
  let phasesService: any;
  let groupService: any;
  let registrationsService: any;
  let teamsService: any;
  let matchMapper: any;
  let dependenciesChecker: any;
  let matchNotifier: any;
  let venuesService: any;
  let tournamentVenuesService: any;

  const phase = { id: 10, phaseType: 'GROUP', tournament: { id: 1 } };
  const matchEntity = {
    id: 5,
    status: MatchStatus.SCHEDULED,
    homeTeamId: 100,
    awayTeamId: 200,
    venueId: 3,
    ticketSalesEnabled: false,
    phase,
  };

  beforeEach(() => {
    matchesRepository = {
      save: jest.fn().mockImplementation(async (m: any) => m),
      findAll: jest.fn(),
      findById: jest.fn(),
      findByPhase: jest.fn(),
      remove: jest.fn(),
    };
    phasesService = { findOneEntity: jest.fn() };
    groupService = { assertTeamBelongsToGroup: jest.fn() };
    registrationsService = { assertTeamRegisteredInTournament: jest.fn() };
    teamsService = {
      findOneEntity: jest.fn().mockImplementation(async (id: number) => ({ id, name: `Team ${id}`, active: true })),
    };
    matchMapper = {
      toEntity: jest.fn().mockReturnValue({}),
      mergeEntity: jest.fn().mockImplementation((m, dto) => {
        if (dto.scheduledAt !== undefined) m.scheduledAt = new Date(dto.scheduledAt);
        if (dto.homeTeamId !== undefined) m.homeTeamId = dto.homeTeamId;
        if (dto.awayTeamId !== undefined) m.awayTeamId = dto.awayTeamId;
        const hadVenue = m.venueId !== null && m.venueId !== undefined;
        if (dto.venueId !== undefined) m.venueId = dto.venueId ?? null;
        if (dto.ticketSalesEnabled !== undefined) m.ticketSalesEnabled = dto.ticketSalesEnabled;
        else if (dto.venueId !== undefined) {
          if (dto.venueId === null) m.ticketSalesEnabled = false;
          else if (!hadVenue) m.ticketSalesEnabled = true;
        }
        return m;
      }),
      toResponseDto: jest.fn().mockImplementation((m) => ({ id: m.id, phaseId: m.phase?.id ?? 10, homeTeamId: m.homeTeamId, awayTeamId: m.awayTeamId, venueId: m.venueId ?? null, ticketSalesEnabled: m.ticketSalesEnabled, status: m.status, scheduledAt: m.scheduledAt ?? new Date('2030-01-01T10:00:00Z') })),
      toResponseDtoList: jest.fn().mockReturnValue([]),
    };
    dependenciesChecker = { hasScoringEvents: jest.fn(), hasBlockingDependencies: jest.fn() };
    matchNotifier = { notifyMatchCreated: jest.fn().mockResolvedValue(undefined) };

    venuesService = { findOne: jest.fn().mockResolvedValue({ id: 3, active: true }) };
    tournamentVenuesService = { isVenueAssignedToTournament: jest.fn().mockResolvedValue(true) };

    service = new MatchesService(
      matchesRepository,
      phasesService,
      groupService,
      registrationsService,
      teamsService,
      matchMapper,
      dependenciesChecker,
      matchNotifier,
      venuesService,
      tournamentVenuesService,
    );
  });

  it('rejects update when moving match to phase in another tournament', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, phase: { id: 10, phaseType: 'GROUP', tournament: { id: 1 } } });
    phasesService.findOneEntity.mockResolvedValue({ id: 20, phaseType: 'GROUP', tournament: { id: 2 } });

    await expect(service.update(5, { phaseId: 20 })).rejects.toMatchObject({
      constructor: ApplicationException,
      errorCase: ErrorCase.INVALID_STATE,
    });
    expect(matchesRepository.save).not.toHaveBeenCalled();
  });

  it('allows update when target phase is in same tournament', async () => {
    const entity = { ...matchEntity, phase: { id: 10, phaseType: 'GROUP', tournament: { id: 1 } } };
    matchesRepository.findById.mockResolvedValue(entity);
    phasesService.findOneEntity.mockResolvedValue({ id: 11, phaseType: 'GROUP', tournament: { id: 1 } });
    teamsService.findOneEntity.mockImplementation(async (id: number) => ({ id, active: true }));
    registrationsService.assertTeamRegisteredInTournament.mockResolvedValue(undefined);
    groupService.assertTeamBelongsToGroup.mockResolvedValue(undefined);

    await expect(service.update(5, { phaseId: 11 })).resolves.toMatchObject({ id: 5 });
    expect(matchesRepository.save).toHaveBeenCalled();
  });

  it('enables ticket sales automatically when assigning first venue on update and flag not sent', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, venueId: null, ticketSalesEnabled: false });

    await expect(service.update(5, { venueId: 3 } as any)).resolves.toMatchObject({ ticketSalesEnabled: true, venueId: 3 });
  });

  it('forces ticket sales false when venue is removed on update', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, venueId: 3, ticketSalesEnabled: true });

    await expect(service.update(5, { venueId: null } as any)).resolves.toMatchObject({ ticketSalesEnabled: false, venueId: null });
  });

  it('respects explicit ticketSalesEnabled when venue is assigned', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, venueId: null, ticketSalesEnabled: false });

    await expect(service.update(5, { venueId: 3, ticketSalesEnabled: false } as any)).resolves.toMatchObject({ ticketSalesEnabled: false, venueId: 3 });
  });

  it('rejects enabling ticket sales without venue', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, venueId: null, ticketSalesEnabled: false });

    await expect(service.update(5, { ticketSalesEnabled: true } as any)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('enables ticket sales by explicit endpoint', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, venueId: 3, ticketSalesEnabled: false });

    await expect(service.enableTicketSales(5)).resolves.toMatchObject({ ticketSalesEnabled: true });
    expect(matchesRepository.save).toHaveBeenCalled();
  });

  it('rejects explicit enable when match has no venue', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, venueId: null, ticketSalesEnabled: false });

    await expect(service.enableTicketSales(5)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('disables ticket sales by explicit endpoint', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, venueId: 3, ticketSalesEnabled: true });

    await expect(service.disableTicketSales(5)).resolves.toMatchObject({ ticketSalesEnabled: false });
  });

  it('blocks remove when blocking dependencies exist', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity });
    dependenciesChecker.hasBlockingDependencies.mockResolvedValue(true);

    await expect(service.remove(5)).rejects.toMatchObject({
      constructor: ApplicationException,
      errorCase: ErrorCase.INVALID_STATE,
    });
    expect(matchesRepository.remove).not.toHaveBeenCalled();
  });

  it('does not fail create when match created notification fails', async () => {
    phasesService.findOneEntity.mockResolvedValue(phase);
    teamsService.findOneEntity.mockImplementation(async (id: number) => ({ id, name: `Team ${id}`, active: true }));
    registrationsService.assertTeamRegisteredInTournament.mockResolvedValue(undefined);
    groupService.assertTeamBelongsToGroup.mockResolvedValue(undefined);
    matchesRepository.save.mockResolvedValue({ id: 5 });
    matchesRepository.findById.mockResolvedValue({ ...matchEntity });
    matchNotifier.notifyMatchCreated.mockRejectedValue(new Error('smtp down'));

    await expect(service.create(10, { scheduledAt: '2030-01-01T10:00:00Z', homeTeamId: 100, awayTeamId: 200 } as any)).resolves.toMatchObject({ id: 5 });
    expect(matchNotifier.notifyMatchCreated).toHaveBeenCalledWith(
      expect.objectContaining({
        matchId: 5,
        phaseId: 10,
        homeTeamId: 100,
        awayTeamId: 200,
        homeTeamName: 'Team 100',
        awayTeamName: 'Team 200',
      }),
    );
  });
});
