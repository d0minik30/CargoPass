/**
 * web/logic/eurToLei.ts
 *
 * What: an EUR amount in lei at a BNR rate, rounded to bani (2 decimals), as the ANAF value field takes it.
 */
export const eurToLei = (eur: number, rate: number): number => Math.round(eur * rate * 100) / 100;
