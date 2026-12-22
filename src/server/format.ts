import { board } from '../data/krypt';

const digits = new Intl.NumberFormat('en-US');
export const amount = (value: number) => `${digits.format(value)} ${board.currency}`;

const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
export const date = (value: Date) => day.format(value);
