import { test } from 'node:test';
import { fullRounds, pairsOf } from './game.mjs';

test('tide: a full round with 1 and with 16 players', () => fullRounds('tide'));
test('tide pairs with the others, and never with a clash', () => pairsOf('tide'));
