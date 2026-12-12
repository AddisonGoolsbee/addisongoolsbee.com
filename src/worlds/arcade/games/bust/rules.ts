import { handValue, isBlackjack, rankValue, settleHand, type Card, type Outcome } from "../../../../vendor/chipstack/blackjack/engine";

export interface Hand {
  cards: Card[];
  wager: number;
  natural: boolean;
  done: boolean;
}

export const canSplit = (hands: Hand[], chips: number) =>
  hands.length === 1 && hands[0].cards.length === 2 && rankValue(hands[0].cards[0].rank) === rankValue(hands[0].cards[1].rank) && chips >= hands[0].wager;

export const canDouble = (hand: Hand, chips: number) => hand.cards.length === 2 && chips >= hand.wager;

export const finished = (hand: Hand) => hand.done || handValue(hand.cards).total >= 21;

export const dealerMustDraw = (dealer: Card[], hands: Hand[]) =>
  handValue(dealer).total < 17 && !isBlackjack(dealer) && hands.some((h) => handValue(h.cards).total <= 21 && !h.natural);

export function settleRound(hands: Hand[], dealer: Card[]) {
  const results = hands.map((h) => settleHand(h.cards, dealer, h.wager, h.natural));
  return {
    outcomes: results.map((r) => r.outcome),
    gross: results.reduce((s, r) => s + r.gross, 0),
    staked: hands.reduce((s, h) => s + h.wager, 0),
  };
}

export const OUTCOME: Record<Outcome, string> = {
  blackjack: "Twenty-one!",
  win: "You win",
  push: "Push",
  lose: "House wins",
  bust: "Bust",
};
