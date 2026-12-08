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
  let betSettler: any;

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

    betSettler = { settleMatch: jest.fn().mockResolvedValue(undefined) };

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
      betSettler,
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

  describe('venue (proposal)', () => {
    const dto = { scheduledAt: '2030-01-01T10:00:00Z', homeTeamId: 100, awayTeamId: 200, venueId: 3 } as any;

    beforeEach(() => {
      phasesService.findOneEntity.mockResolvedValue(phase);
      teamsService.findOneEntity.mockImplementation(async (id: number) => ({ id, active: true }));
      registrationsService.assertTeamRegisteredInTournament.mockResolvedValue(undefined);
      groupService.assertTeamBelongsToGroup.mockResolvedValue(undefined);
      matchesRepository.save.mockResolvedValue({ id: 5 });
      matchesRepository.findById.mockResolvedValue({ ...matchEntity });
    });

    it('creates a match with a venue assigned to the tournament', async () => {
      await expect(service.create(10, dto)).resolves.toMatchObject({ id: 5 });
      expect(tournamentVenuesService.isVenueAssignedToTournament).toHaveBeenCalledWith(1, 3);
    });

    it('answers 409 when the venue is not assigned to the tournament', async () => {
      tournamentVenuesService.isVenueAssignedToTournament.mockResolvedValue(false);

      await expect(service.create(10, dto)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
      expect(matchesRepository.save).not.toHaveBeenCalled();
    });

    it('answers 409 when the venue is inactive', async () => {
      venuesService.findOne.mockResolvedValue({ id: 3, active: false });

      await expect(service.create(10, dto)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
    });

    it('does not check the venue when none is sent', async () => {
      await service.create(10, { ...dto, venueId: undefined });

      expect(venuesService.findOne).not.toHaveBeenCalled();
    });
  });

  it('starts a scheduled match with assigned teams', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, status: MatchStatus.SCHEDULED });
    matchesRepository.save.mockImplementation(async (m) => m);

    const result = await service.startMatch(5);

    expect(result).toMatchObject({ id: 5 });
    expect(matchesRepository.save).toHaveBeenCalledWith(expect.objectContaining({ status: MatchStatus.IN_PROGRESS }));
  });

  it('rejects start when match is not scheduled', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, status: MatchStatus.IN_PROGRESS });

    await expect(service.startMatch(5)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('allows updateResult for scheduled and in_progress matches', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, status: MatchStatus.SCHEDULED });
    matchesRepository.save.mockImplementation(async (m) => m);
    await expect(service.updateResult(5, 2, 1)).resolves.toBeDefined();

    matchesRepository.findById.mockResolvedValue({ ...matchEntity, status: MatchStatus.IN_PROGRESS });
    await expect(service.updateResult(5, 3, 3)).resolves.toBeDefined();
  });

  it('rejects updateResult for finished or cancelled matches', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, status: MatchStatus.FINISHED });
    await expect(service.updateResult(5, 1, 0)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });

    matchesRepository.findById.mockResolvedValue({ ...matchEntity, status: MatchStatus.CANCELLED });
    await expect(service.updateResult(5, 1, 0)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('finishMatch requires in_progress and uses current score when omitted', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, status: MatchStatus.IN_PROGRESS, homeScore: 2, awayScore: 1 });
    matchesRepository.save.mockImplementation(async (m) => m);

    await service.finishMatch(5);

    expect(matchesRepository.save).toHaveBeenCalledWith(expect.objectContaining({ status: MatchStatus.FINISHED, homeScore: 2, awayScore: 1 }));
  });

  it('finishMatch uses incoming scores when provided', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, status: MatchStatus.IN_PROGRESS, homeScore: 2, awayScore: 1 });
    matchesRepository.save.mockImplementation(async (m) => m);

    await service.finishMatch(5, 9, 9);

    expect(matchesRepository.save).toHaveBeenCalledWith(expect.objectContaining({ status: MatchStatus.FINISHED, homeScore: 9, awayScore: 9 }));
  });

  it('finishMatch settles the bets of the match with the caller token (HU-GC-11 C17)', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, status: MatchStatus.IN_PROGRESS, homeScore: 2, awayScore: 1 });
    matchesRepository.save.mockImplementation(async (m) => m);

    await service.finishMatch(5, undefined, undefined, 'Bearer admin');

    expect(betSettler.settleMatch).toHaveBeenCalledWith(5, 'Bearer admin');
  });

  it('finishMatch still finishes the match when the settlement fails', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, status: MatchStatus.IN_PROGRESS, homeScore: 2, awayScore: 1 });
    matchesRepository.save.mockImplementation(async (m) => m);
    betSettler.settleMatch.mockRejectedValue(new Error('db down'));

    await expect(service.finishMatch(5)).resolves.toBeDefined();
    expect(matchesRepository.save).toHaveBeenCalledWith(expect.objectContaining({ status: MatchStatus.FINISHED }));
  });

  it('cancelMatch cancels a scheduled match and voids its bets (HU-GC-11 C20)', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, status: MatchStatus.SCHEDULED });
    matchesRepository.save.mockImplementation(async (m) => m);

    await service.cancelMatch(5, 'Bearer admin');

    expect(matchesRepository.save).toHaveBeenCalledWith(expect.objectContaining({ status: MatchStatus.CANCELLED }));
    expect(betSettler.settleMatch).toHaveBeenCalledWith(5, 'Bearer admin');
  });

  it('cancelMatch rejects a finished match', async () => {
    matchesRepository.findById.mockResolvedValue({ ...matchEntity, status: MatchStatus.FINISHED });

    await expect(service.cancelMatch(5)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
    expect(betSettler.settleMatch).not.toHaveBeenCalled();
  });
});