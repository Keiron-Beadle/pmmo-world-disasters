import { test } from 'node:test';
import { fullRounds, pairsOf } from './game.mjs';

test('storm: a full round with 1 and with 16 players', () => fullRounds('storm'));
test('storm pairs with the others, and never with a clash', () => pairsOf('storm'));
