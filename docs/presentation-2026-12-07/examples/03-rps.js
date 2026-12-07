import { classifyHand } from './hand-recognition.snapshot.js';
import { beats } from './game-rules.snapshot.js';
// Энэ demo бот нь online server lifecycle биш. Үр дүнгийн дүрэм нь бодит код.
export function classifyAndPlay(points, worldPoints, botMove) {
  const gesture=classifyHand(points,'rps',worldPoints);
  return gesture ? {gesture,result:beats('rps',gesture.id,botMove)} : null;
}
