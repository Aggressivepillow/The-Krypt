import { architekt, board, roles } from '../data/krypt';
import type { Shown } from './board';
import { amount, date } from './format';

export const partName = (part: string) => roles.find((role) => role.id === part)?.name ?? architekt.name;

/** The lines of a request that this member may see, as name and value. */
export function facts(request: Shown): [name: string, value: string][] {
  return [
    ['Koffer', request.koffer.name],
    ['Posted', date(request.posted)],
    ['Needed by', request.neededBy && date(request.neededBy)],
    ['Escort', request.escort && 'Wanted on the run'],
    ['Thanks', request.thanks && [board.stars[request.thanks.stars], request.thanks.note].filter(Boolean).join(': ')],
    ['Goes to', request.destination],
    ['Exact spot', request.destinationSpot ?? (request.spotSealed && board.spot.sealed)],
    ['Lies at', request.pickup],
    ['Exactly at', request.pickupSpot],
    ['Price', request.price !== undefined && amount(request.price)],
    ['Harvester is paid', request.harvesterPay !== undefined && amount(request.harvesterPay)],
    ['Runner is paid', request.runnerPay !== undefined && amount(request.runnerPay)],
    ['Put down before by', request.droppedBy],
    ...request.names.map(({ part, name }) => [partName(part), name]),
  ].filter(([, value]) => value) as [string, string][];
}

/** Actions that end or undo something, so they are asked twice. */
export const guarded: Shown['actions'] = ['drop-price', 'drop-hunt', 'drop-koffer', 'withdraw', 'call-off', 'strike'];
