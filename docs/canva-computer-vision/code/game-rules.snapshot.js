export const fingerNames = ['Эрхий', 'Долоовор', 'Дунд', 'Ядам', 'Чигчий'];

export const isValidGame = game => ['rps', 'huruudah', 'count', 'guess'].includes(game);

export function beats(game, first, second, target = null) {
  if (!isValidMove(game, first) || !isValidMove(game, second) || first === second) return 0;
  if (game === 'guess') {
    if (!Number.isInteger(target) || target < 0 || target > 5) return 0;
    const a = Math.abs(Number(first.slice(6)) - target), b = Math.abs(Number(second.slice(6)) - target);
    return a === b ? 0 : a < b ? 1 : -1;
  }
  if (game === 'count') {
    const a = Number(first.replace('count-', ''));
    const b = Number(second.replace('count-', ''));
    return a === b ? 0 : a > b ? 1 : -1;
  }
  if (game === 'rps') {
    if (['rock:scissors', 'scissors:paper', 'paper:rock'].includes(`${first}:${second}`)) return 1;
    if (['scissors:rock', 'paper:scissors', 'rock:paper'].includes(`${first}:${second}`)) return -1;
    return 0;
  }
  if (game !== 'huruudah') return 0;
  const a = fingerNames.indexOf(first), b = fingerNames.indexOf(second);
  if (a < 0 || b < 0) return 0;
  const distance = (b - a + fingerNames.length) % fingerNames.length;
  return distance === 1 ? 1 : distance === fingerNames.length - 1 ? -1 : 0;
}

export function isValidMove(game, move) {
  if (game === 'rps') return ['rock', 'paper', 'scissors'].includes(move);
  if (game === 'count' || game === 'guess') return typeof move === 'string' && /^count-[0-5]$/.test(move);
  return game === 'huruudah' && fingerNames.includes(move);
}

export const cleanName = value => typeof value === 'string' ? value.trim().replace(/[<>\u0000-\u001f]/g, '').slice(0, 18) : '';
export const cleanStake = value => typeof value === 'string' ? value.trim().replace(/[<>\u0000-\u001f]/g, '').slice(0, 120) : '';
export const isCashStake = value => /₮|[$€£¥￥₽₹₿]|\b(?:usd|mnt|tugrik|tugrug|dollar|dollars|cash|money|bitcoin|ethereum|crypto|cent|cents|yen|won)\b|\d+(?:[.,]\d+)?\s*(?:mnt|tugrik|tugrug|usd|eur|gbp|jpy|cny|rub|inr)\b|мөнгө|төгрөг|төг\b/i.test(value);
