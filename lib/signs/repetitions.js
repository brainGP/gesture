export const emptyRepetitions = () => Array(5).fill(null);
export function updateRepetition(slots, index, sample) {
  if (!Array.isArray(slots) || slots.length !== 5 || !Number.isInteger(index) || index<0 || index>4) throw new Error('Invalid repetition slot.');
  return slots.map((value,i)=>i===index?sample:value);
}
