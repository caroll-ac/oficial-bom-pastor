// Prisma devolve ids como BigInt, que o JSON.stringify do Express não serializa.
// Importado uma vez no bootstrap (main.ts) para que respostas com ids brutos virem texto, sem perda de precisão.
declare global {
  interface BigInt {
    toJSON(): string;
  }
}

if (!('toJSON' in BigInt.prototype)) {
  Object.defineProperty(BigInt.prototype, 'toJSON', {
    value: function toJSON(this: bigint) {
      return this.toString();
    },
    configurable: true,
    writable: true,
  });
}

export {};
