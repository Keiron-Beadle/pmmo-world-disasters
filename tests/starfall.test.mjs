import { test } from 'node:test';
import { fullRounds, pairsOf } from './game.mjs';

test('starfall: a full round with 1 and with 16 players', () => fullRounds('starfall'));
test('starfall pairs with the others, and never with a clash', () => pairsOf('starfall'));
