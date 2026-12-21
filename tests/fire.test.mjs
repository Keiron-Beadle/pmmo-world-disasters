import { test } from 'node:test';
import { fullRounds, pairsOf } from './game.mjs';

test('fire: a full round with 1 and with 16 players', () => fullRounds('fire'));
test('fire pairs with the others, and never with a clash', () => pairsOf('fire'));
