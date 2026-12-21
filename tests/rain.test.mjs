import { test } from 'node:test';
import { fullRounds } from './game.mjs';

test('rain: a full round with 1 and with 16 players', () => fullRounds('rain'));
