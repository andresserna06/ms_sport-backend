// Email templates of HU-GC-11 (user-facing text in Spanish).

const SELECTION_LABELS: Record<string, string> = {
  HOME_WIN: 'Gana el local',
  DRAW: 'Empate',
  AWAY_WIN: 'Gana el visitante',
};

const STATUS_LABELS: Record<string, string> = {
  WON: 'Ganada',
  LOST: 'Perdida',
  VOID: 'Anulada',
};

export interface BetEmailMatch {
  matchId: number;
  homeTeamName: string | null;
  awayTeamName: string | null;
}

export interface BetPlacedNotificationPayload extends BetEmailMatch {
  betId: number;
  email: string;
  selection: string;
  amount: number;
  odds: number;
  potentialPayout: number;
}

export interface BetSettledNotificationPayload extends BetEmailMatch {
  betId: number;
  fanUserId: number;
  selection: string;
  amount: number;
  odds: number;
  status: string;
  payoutAmount: number;
  authorizationHeader?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function matchLabel(data: BetEmailMatch): string {
  const home = data.homeTeamName ?? 'Local';
  const away = data.awayTeamName ?? 'Visitante';
  return `${home} vs ${away}`;
}

function money(value: number): string {
  return value.toFixed(2);
}

export function buildBetPlacedEmail(data: BetPlacedNotificationPayload): {
  subject: string;
  htmlContent: string;
} {
  const label = matchLabel(data);
  const subject = `Apuesta registrada: ${label}`;
  const htmlContent = [
    `<h2>Tu apuesta #${data.betId} fue registrada</h2>`,
    `<p><strong>Partido:</strong> ${escapeHtml(label)} (#${data.matchId})</p>`,
    '<ul>',
    `<li><strong>Selección:</strong> ${SELECTION_LABELS[data.selection] ?? escapeHtml(data.selection)}</li>`,
    `<li><strong>Valor apostado:</strong> ${money(data.amount)}</li>`,
    `<li><strong>Cuota:</strong> ${money(data.odds)}</li>`,
    `<li><strong>Pago si ganas:</strong> ${money(data.potentialPayout)}</li>`,
    '</ul>',
  ].join('');
  return { subject, htmlContent };
}

export function buildBetSettledEmail(data: BetSettledNotificationPayload): {
  subject: string;
  htmlContent: string;
} {
  const label = matchLabel(data);
  const status = STATUS_LABELS[data.status] ?? data.status;
  const subject = `Apuesta ${status.toLowerCase()}: ${label}`;
  const payoutText =
    data.status === 'VOID'
      ? `Valor devuelto: ${money(data.payoutAmount)}`
      : `Valor a pagar: ${money(data.payoutAmount)}`;
  const htmlContent = [
    `<h2>Tu apuesta #${data.betId} fue liquidada</h2>`,
    `<p><strong>Partido:</strong> ${escapeHtml(label)} (#${data.matchId})</p>`,
    '<ul>',
    `<li><strong>Estado:</strong> ${status}</li>`,
    `<li><strong>Selección:</strong> ${SELECTION_LABELS[data.selection] ?? escapeHtml(data.selection)}</li>`,
    `<li><strong>Valor apostado:</strong> ${money(data.amount)}</li>`,
    `<li><strong>Cuota:</strong> ${money(data.odds)}</li>`,
    `<li><strong>${payoutText}</strong></li>`,
    '</ul>',
  ].join('');
  return { subject, htmlContent };
}
