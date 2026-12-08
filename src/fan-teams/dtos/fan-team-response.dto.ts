export class FanTeamFanDto {
  id!: number;
  userId!: number;
  active!: boolean;
}

export class FanTeamTeamDto {
  id!: number;
  name!: string;
  city!: string;
  active!: boolean;
  logo?: string | null;
}

export class FanTeamResponseDto {
  id!: number;
  fanId!: number;
  teamId!: number;
  fan?: FanTeamFanDto;
  team?: FanTeamTeamDto;
}
