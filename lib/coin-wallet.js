import { randomUUID } from 'node:crypto';

export const coinDay = (now = Date.now()) => new Date(now + 8 * 3600000).toISOString().slice(0, 10);

export function createCoinWallet({ Account, CoinPot, connection, isConnected }) {
  async function grantDaily(accountId, session, now = Date.now()) {
    const day = coinDay(now);
    await Account.updateOne({ _id: accountId, $or: [{ dailyGrantDay: { $lt: day } }, { dailyGrantDay: { $exists: false } }] },
      { $inc: { coins: 100 }, $set: { dailyGrantDay: day } }, { session });
  }

  async function settlePot(id, winnerId = null, existingSession) {
    const work=async session => {
      const pot = await CoinPot.findOne({ _id: id, state: 'held' }).session(session);
      if (!pot) return;
      if (winnerId && !pot.accounts.some(id => String(id) === String(winnerId))) throw new Error('Winner is not in this pot.');
      if (winnerId) await Account.updateOne({ _id: winnerId }, { $inc: { coins: pot.amount * pot.accounts.length } }, { session });
      else for (const accountId of pot.accounts) await Account.updateOne({ _id: accountId }, { $inc: { coins: pot.amount } }, { session });
      pot.state = winnerId ? 'settled' : 'refunded';
      pot.winnerId = winnerId; pot.settledAt = new Date();
      await pot.save({ session });
    };
    if(existingSession)await work(existingSession);else await connection.transaction(work);
  }

  async function reservePot(room, players, existingSession) {
    if (!Number.isSafeInteger(room.coinBet) || room.coinBet <= 0 || room.coinBet > 10000 || players.length !== 2 || players.some(p => !p.accountId) || String(players[0].accountId) === String(players[1].accountId)) throw new Error('Coin matches require two different signed-in accounts and a valid stake.');
    const id = randomUUID();
    const work=async session => {
      for (const player of players) {
        await grantDaily(player.accountId, session);
        const debit = await Account.updateOne({ _id: player.accountId, coins: { $gte: room.coinBet } }, { $inc: { coins: -room.coinBet } }, { session });
        if (!debit.modifiedCount) throw new Error('A player does not have enough coins.');
      }
      if (players.some(p => !isConnected(p))) throw new Error('A player disconnected before the match started.');
      await CoinPot.create([{ _id: id, state: 'held', runtime:existingSession?'shared':'standalone', roomKey:room.matchId?`game:${room.code}`:undefined, amount: room.coinBet, accounts: players.map(p => p.accountId) }], { session });
    };
    if(existingSession)await work(existingSession);else await connection.transaction(work);
    room.potId = id;
  }
  return { grantDaily, settlePot, reservePot };
}
