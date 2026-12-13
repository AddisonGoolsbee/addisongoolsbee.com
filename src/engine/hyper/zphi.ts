export type Z = readonly [bigint, bigint];
export type ZM = readonly Z[];

export const PHI = (1 + Math.sqrt(5)) / 2;

export const z = (p: number | bigint, q: number | bigint = 0n): Z => [BigInt(p), BigInt(q)];

export const zadd = (a: Z, b: Z): Z => [a[0] + b[0], a[1] + b[1]];

export const zmul = (a: Z, b: Z): Z => {
  const qs = a[1] * b[1];
  return [a[0] * b[0] + qs, a[0] * b[1] + a[1] * b[0] + qs];
};

export const zeq = (a: Z, b: Z) => a[0] === b[0] && a[1] === b[1];

export const zfloat = (a: Z) => Number(a[0]) + Number(a[1]) * PHI;

export function zmmul(a: ZM, b: ZM): ZM {
  const out: Z[] = [];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) out.push(zadd(zadd(zmul(a[i * 3], b[j]), zmul(a[i * 3 + 1], b[3 + j])), zmul(a[i * 3 + 2], b[6 + j])));
  return out;
}

export const zcolumn = (m: ZM, j: number) => [m[j], m[3 + j], m[6 + j]];

export const zkey = (v: Z[]) => v.map((c) => `${c[0]}:${c[1]}`).join(",");

export function zless(a: Z[], b: Z[]) {
  for (let i = 0; i < a.length; i++) {
    for (let k = 0; k < 2; k++) {
      if (a[i][k] < b[i][k]) return true;
      if (a[i][k] > b[i][k]) return false;
    }
  }
  return false;
}
