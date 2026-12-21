import { test } from 'node:test';
import { fullRounds, pairsOf } from './game.mjs';

test('tremor: a full round with 1 and with 16 players', () => fullRounds('tremor'));
test('tremor pairs with the others, and never with a clash', () => pairsOf('tremor'));
