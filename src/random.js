// Discard the incomplete last interval so every ticket has exactly the same odds.
export function randomIndex(size) {
  if (!Number.isInteger(size) || size < 1 || size > 2 ** 32)
    throw new RangeError('Invalid draw size')
  const limit = 2 ** 32 - (2 ** 32 % size)
  const value = new Uint32Array(1)
  do crypto.getRandomValues(value)
  while (value[0] >= limit)
  return value[0] % size
}
