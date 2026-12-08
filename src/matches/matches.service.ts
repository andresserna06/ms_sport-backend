import { Inject, Injectable, Logger } from '@nestjs/common';
import { BET_SETTLER, type BetSettler } from '../bets/ports/bet-settler.port';
import { ApplicationException } from '../exception/application.exception';
import { ErrorCase } from '../exception/error-case.enum';
import { MATCH_NOTIFIER, type MatchNotifier } from '../notifications/ports/match-notifier.port';
import { Phase } from '../phases/base/entities/phase.entity';
import { PhasesService } from '../phases/base/phases.service';
import { GroupService } from '../phases/group/group.service';
import { RegistrationsService } from '../registrations/registrations.service';
import { TeamsService } from '../teams/services/teams.service';
import { TournamentVenuesService } from '../tournament-venues/services/tournament-venues.service';
import { VenuesService } from '../venues/services/venues.service';
import { CreateMatchDto } from './dto/create-match.dto';
import { MatchResponseDto } from './dto/match-response.dto';
import { UpdateMatchDto } from './dto/update-match.dto';
import { Match, MatchStatus } from './entities/match.entity';
import { MatchMapper } from './mappers/match.mapper';
import {
  MATCH_DEPENDENCIES_CHECKER,
  type MatchDependenciesChecker,
} from './repositories/match-dependencies.port';
import { MATCH_REPOSITORY, type MatchRepository } from './repositories/matches.repository';

@Injectable()
export class MatchesService {
  private readonly logger = new Logger(MatchesService.name);

  constructor(
    @Inject(MATCH_REPOSITORY)
    private readonly matchesRepository: MatchRepository,
    private readonly phasesService: PhasesService,
    private readonly groupService: GroupService,
    private readonly registrationsService: RegistrationsService,
    private readonly teamsService: TeamsService,
    private readonly matchMapper: MatchMapper,
    @Inject(MATCH_DEPENDENCIES_CHECKER)
    private readonly dependenciesChecker: MatchDependenciesChecker,
    @Inject(MATCH_NOTIFIER)
    private readonly matchNotifier: MatchNotifier,
    private readonly venuesService: VenuesService,
    private readonly tournamentVenuesService: TournamentVenuesService,
    @Inject(BET_SETTLER)
    private readonly betSettler: BetSettler,
  ) {}

  async create(
    phaseId: number,
    dto: CreateMatchDto,
    authorizationHeader?: string,
  ): Promise<MatchResponseDto> {
    const phase = await this.getPhaseOrFail(phaseId);
    this.assertScheduledAtAfterTournamentStart(phase, dto.scheduledAt);
    await this.validateTeamsForPhase(phase, dto.homeTeamId, dto.awayTeamId);
    await this.assertVenueUsable(dto.venueId, phase.tournament!.id);
    this.assertTicketSalesFlag(dto.ticketSalesEnabled, dto.venueId);
    const saved = await this.matchesRepository.save(this.matchMapper.toEntity(dto, phase));
    const created = await this.findOne(saved.id);
    await this.notifyMatchCreated(created, phase.id, authorizationHeader);
    return created;
  }

  async findAll(filters?: { tournamentId?: number; phaseId?: number; salesEnabled?: boolean }): Promise<MatchResponseDto[]> {
    return this.matchMapper.toResponseDtoList(await this.matchesRepository.findAll(filters));
  }

  async findOne(id: number): Promise<MatchResponseDto> {
    return this.matchMapper.toResponseDto(await this.getMatchOrFail(id));
  }

  async findByPhase(phaseId: number): Promise<MatchResponseDto[]> {
    await this.getPhaseOrFail(phaseId);
    return this.matchMapper.toResponseDtoList(await this.matchesRepository.findByPhase(phaseId), phaseId);
  }

  async update(id: number, dto: UpdateMatchDto): Promise<MatchResponseDto> {
    const match = await this.getMatchOrFail(id);
    if (match.status !== MatchStatus.SCHEDULED) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El partido ${id} no se puede modificar porque su estado es ${match.status}`,
      );
    }

    const targetPhase =
      dto.phaseId !== undefined ? await this.getPhaseOrFail(dto.phaseId) : match.phase;
    const currentTournamentId = match.phase?.tournament?.id;
    const targetTournamentId = targetPhase.tournament?.id;
    if (
      currentTournamentId !== undefined &&
      targetTournamentId !== undefined &&
      currentTournamentId !== targetTournamentId
    ) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `No se puede mover el partido ${id} a una fase de otro torneo`,
      );
    }

    const homeTeamId =
      dto.homeTeamId !== undefined ? dto.homeTeamId : (match.homeTeamId ?? undefined);
    const awayTeamId =
      dto.awayTeamId !== undefined ? dto.awayTeamId : (match.awayTeamId ?? undefined);
    await this.validateTeamsForPhase(targetPhase, homeTeamId, awayTeamId);

    const effectiveVenueId = dto.venueId !== undefined ? (dto.venueId ?? undefined) : (match.venueId ?? undefined);
    await this.assertVenueUsable(effectiveVenueId, targetPhase.tournament!.id);

    let effectiveSalesEnabled = match.ticketSalesEnabled;
    if (dto.ticketSalesEnabled !== undefined) {
      effectiveSalesEnabled = dto.ticketSalesEnabled;
    } else if (dto.venueId !== undefined) {
      if (dto.venueId === null) {
        effectiveSalesEnabled = false;
      } else if (match.venueId === null) {
        effectiveSalesEnabled = true;
      }
    }
    this.assertTicketSalesFlag(effectiveSalesEnabled, effectiveVenueId);

    if (dto.phaseId !== undefined) match.phase = targetPhase;
    const saved = await this.matchesRepository.save(this.matchMapper.mergeEntity(match, dto));
    return this.matchMapper.toResponseDto(saved);
  }

  async enableTicketSales(id: number): Promise<MatchResponseDto> {
    const match = await this.getMatchOrFail(id);
    const venueId = match.venueId ?? undefined;
    this.assertTicketSalesFlag(true, venueId);
    match.ticketSalesEnabled = true;
    return this.matchMapper.toResponseDto(await this.matchesRepository.save(match));
  }

  async disableTicketSales(id: number): Promise<MatchResponseDto> {
    const match = await this.getMatchOrFail(id);
    match.ticketSalesEnabled = false;
    return this.matchMapper.toResponseDto(await this.matchesRepository.save(match));
  }

  async remove(id: number): Promise<void> {
    const match = await this.getMatchOrFail(id);
    if (match.status !== MatchStatus.SCHEDULED) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `No se puede eliminar el partido ${id} porque su estado es ${match.status}`,
      );
    }
    const hasBlockingDependencies =
      (await this.dependenciesChecker.hasBlockingDependencies?.(id)) ??
      (await this.dependenciesChecker.hasScoringEvents(id));
    if (hasBlockingDependencies) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `No se puede eliminar el partido ${id} porque tiene informaci?n asociada que lo impide`,
      );
    }
    await this.matchesRepository.remove(match);
  }

  async updateResult(id: number, homeScore: number, awayScore: number): Promise<MatchResponseDto> {
    const match = await this.getMatchOrFail(id);
    if ([MatchStatus.FINISHED, MatchStatus.CANCELLED].includes(match.status)) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `No se puede registrar resultado en el partido ${id} porque su estado es ${match.status}`,
      );
    }
    if (![MatchStatus.SCHEDULED, MatchStatus.IN_PROGRESS].includes(match.status)) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `No se puede registrar resultado en el partido ${id} porque su estado es ${match.status}`,
      );
    }
    this.assertTeamsAssigned(match);
    match.homeScore = homeScore;
    match.awayScore = awayScore;
    return this.matchMapper.toResponseDto(await this.matchesRepository.save(match));
  }

  async finishMatch(
    id: number,
    homeScore?: number,
    awayScore?: number,
    authorizationHeader?: string,
  ): Promise<MatchResponseDto> {
    const match = await this.getMatchOrFail(id);
    if (match.status === MatchStatus.CANCELLED) {
      throw new ApplicationException(ErrorCase.INVALID_STATE, `No se puede finalizar el partido ${id} porque est? cancelado`);
    }
    if (match.status === MatchStatus.FINISHED) {
      throw new ApplicationException(ErrorCase.INVALID_STATE, `El partido ${id} ya se encuentra finalizado`);
    }
    if (match.status !== MatchStatus.IN_PROGRESS) {
      throw new ApplicationException(ErrorCase.INVALID_STATE, `Solo se puede finalizar un partido en estado IN_PROGRESS`);
    }
    this.assertTeamsAssigned(match);
    const finalHomeScore = homeScore ?? match.homeScore;
    const finalAwayScore = awayScore ?? match.awayScore;
    if (finalHomeScore === null || finalAwayScore === null) {
      throw new ApplicationException(ErrorCase.INVALID_STATE, `Para finalizar el partido ${id} se requiere registrar el marcador de ambos equipos`);
    }
    match.homeScore = finalHomeScore;
    match.awayScore = finalAwayScore;
    match.status = MatchStatus.FINISHED;
    const saved = await this.matchesRepository.save(match);
    // HU-GC-11 (C17): the bets are settled as soon as the match finishes.
    await this.settleBets(id, authorizationHeader);
    return this.matchMapper.toResponseDto(saved);
  }

  async startMatch(id: number): Promise<MatchResponseDto> {
    const match = await this.getMatchOrFail(id);
    if (match.status !== MatchStatus.SCHEDULED) {
      throw new ApplicationException(ErrorCase.INVALID_STATE, 'Solo se puede iniciar un partido en estado SCHEDULED');
    }
    this.assertTeamsAssigned(match);
    match.status = MatchStatus.IN_PROGRESS;
    return this.matchMapper.toResponseDto(await this.matchesRepository.save(match));
  }

  // HU-GC-11 (C20): a SCHEDULED or IN_PROGRESS match can be cancelled; its
  // pending bets are voided (amount refunded).
  async cancelMatch(id: number, authorizationHeader?: string): Promise<MatchResponseDto> {
    const match = await this.getMatchOrFail(id);
    if (match.status !== MatchStatus.SCHEDULED && match.status !== MatchStatus.IN_PROGRESS) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        'Solo se puede cancelar un partido en estado SCHEDULED o IN_PROGRESS',
      );
    }
    match.status = MatchStatus.CANCELLED;
    const saved = await this.matchesRepository.save(match);
    await this.settleBets(id, authorizationHeader);
    return this.matchMapper.toResponseDto(saved);
  }

  // HU-GC-11: settles (or voids, if cancelled) the pending bets of the match.
  // A failure never undoes the finish or the cancellation: it is logged and the
  // admin can retry with POST /matches/:matchId/bets/settlement.
  private async settleBets(id: number, authorizationHeader?: string): Promise<void> {
    try {
      await this.betSettler.settleMatch(id, authorizationHeader);
    } catch (error) {
      this.logger.error(`No se pudieron liquidar las apuestas del partido ${id}: ${String(error)}`);
    }
  }

  private async getMatchOrFail(id: number): Promise<Match> {
    const match = await this.matchesRepository.findById(id);
    if (!match) throw new ApplicationException(ErrorCase.NOT_FOUND, `No existe un partido con el id ${id}`);
    return match;
  }

  private async getPhaseOrFail(id: number): Promise<Phase> {
    const phase = await this.phasesService.findOneEntity(id);
    if (!phase) throw new ApplicationException(ErrorCase.NOT_FOUND, `No existe una fase con el id ${id}`);
    if (!phase.tournament?.id) {
      throw new ApplicationException(ErrorCase.INVALID_STATE, `La fase ${id} no tiene un torneo asociado`);
    }
    return phase;
  }

  private async validateTeamsForPhase(phase: Phase, homeTeamId?: number, awayTeamId?: number): Promise<void> {
    const isGroup = phase.phaseType === 'GROUP';
    if (isGroup && (homeTeamId === undefined || awayTeamId === undefined)) {
      throw new ApplicationException(ErrorCase.INVALID_OPERATION, 'Los partidos de fase de grupos requieren equipo local y visitante');
    }
    if (homeTeamId === undefined && awayTeamId === undefined) return;
    if (homeTeamId !== undefined && awayTeamId !== undefined && homeTeamId === awayTeamId) {
      throw new ApplicationException(ErrorCase.INVALID_OPERATION, 'Un equipo no puede competir contra s? mismo');
    }
    const tournamentId = phase.tournament!.id;
    for (const [label, teamId] of [['local', homeTeamId], ['visitante', awayTeamId]] as const) {
      if (teamId === undefined) continue;
      await this.assertTeamCanParticipate(teamId, tournamentId, phase, label);
    }
  }

  private async assertTeamCanParticipate(teamId: number, tournamentId: number, phase: Phase, label: 'local' | 'visitante'): Promise<void> {
    const team = await this.teamsService.findOneEntity(teamId);
    if (!team) throw new ApplicationException(ErrorCase.NOT_FOUND, `No existe un equipo con el id ${teamId}`);
    if (!team.active) throw new ApplicationException(ErrorCase.INVALID_STATE, `El equipo ${label} ${teamId} est? inactivo`);
    await this.registrationsService.assertTeamRegisteredInTournament(teamId, tournamentId);
    if (phase.phaseType === 'GROUP') {
      await this.groupService.assertTeamBelongsToGroup(teamId, phase.id);
    }
  }

  // (Propuesta) Class diagram: Venue (1) - Match (n) and Tournament - Venue through
  // TournamentVenue. The venue is optional, but when sent it must exist, be active
  // and be assigned to the tournament of the match.
  private async assertVenueUsable(venueId: number | undefined, tournamentId: number): Promise<void> {
    if (venueId === undefined) return;
    const venue = await this.venuesService.findOne(venueId);
    if (!venue.active) {
      throw new ApplicationException(ErrorCase.INVALID_STATE, `El escenario ${venueId} est? inactivo`);
    }
    const assigned = await this.tournamentVenuesService.isVenueAssignedToTournament(tournamentId, venueId);
    if (!assigned) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El escenario ${venueId} no est? asociado al torneo ${tournamentId}`,
      );
    }
  }

  private assertTicketSalesFlag(ticketSalesEnabled: boolean | undefined, venueId: number | undefined): void {
    if (ticketSalesEnabled === true && venueId === undefined) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        'No se puede habilitar la venta de entradas sin un escenario asignado al partido',
      );
    }
  }

  private assertTeamsAssigned(match: Match): void {
    if (match.homeTeamId === null || match.awayTeamId === null) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El partido ${match.id} no tiene equipos participantes asignados`,
      );
    }
  }

  private assertScheduledAtAfterTournamentStart(phase: Phase, scheduledAt: string): void {
    const tournamentStart = phase.tournament?.startDate;
    if (!tournamentStart) return;
    const matchDate = String(scheduledAt).slice(0, 10);
    if (matchDate < tournamentStart) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `La fecha del partido no puede ser anterior al inicio del torneo (${tournamentStart})`,
      );
    }
  }

  private async notifyMatchCreated(
    match: MatchResponseDto,
    phaseId: number,
    authorizationHeader?: string,
  ): Promise<void> {
    try {
      const [homeTeamName, awayTeamName] = await Promise.all([
        this.resolveTeamName(match.homeTeamId),
        this.resolveTeamName(match.awayTeamId),
      ]);
      await this.matchNotifier.notifyMatchCreated({
        matchId: match.id,
        phaseId,
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        homeTeamName,
        awayTeamName,
        scheduledAt: new Date(match.scheduledAt).toISOString(),
        authorizationHeader,
      });
    } catch (error) {
      this.logger.warn(
        `No se pudo enviar la notificaci?n de creaci?n del partido #${match.id}: ${String(error)}`,
      );
    }
  }

  private async resolveTeamName(teamId: number | null): Promise<string | undefined> {
    if (teamId === null) return undefined;
    try {
      const team = await this.teamsService.findOneEntity(teamId);
      return team?.name ?? `Equipo ${teamId}`;
    } catch {
      return `Equipo ${teamId}`;
    }
  }
}