/** Maildeki bağlantı: `#/sifre-yenile/<jeton>`. Jeton # sonrasında olduğu için sunucu kaydına düşmez. */
export const sifreJetonu = (hash: string) => hash.match(/^#\/sifre-yenile\/([\w-]{20,200})$/)?.[1] ?? null
