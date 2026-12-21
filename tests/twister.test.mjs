import { test } from 'node:test';
import { fullRounds, pairsOf } from './game.mjs';

test('twister: a full round with 1 and with 16 players', () => fullRounds('twister'));
test('twister pairs with the others, and never with a clash', () => pairsOf('twister'));
