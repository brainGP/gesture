// Repository root-оос: node docs/presentation-2026-12-07/examples/04-personal-signs.mjs
// SYNTHETIC ҮЗҮҮЛЭН. Бодит камерын accuracy хэмжихгүй.
import { motionFrames } from '../../../tests/fixtures/sign-motion.js';
import { encodeSampleV3 } from '../../../lib/signs/sample-v3.js';
import { buildDictionary, recognizeSequence } from '../../../lib/signs/recognition.js';
const metadata={configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-07T00:00:00Z',aspectRatio:4/3};
const frames=motionFrames({count:150,step:1000/30,movement:'wave',shape:.5});
const sample=encodeSampleV3(frames,metadata);
const dictionary=buildDictionary([{_id:'demo',meaning:'Сайн байна уу',gloss:'Hello',samples:[sample]}]);
const result=recognizeSequence(frames,dictionary);
console.log(JSON.stringify({warning:'Synthetic self-match: accuracy биш!',schema:sample.schemaVersion,frames:sample.frameCount,quality:sample.quality,templateCount:dictionary.templates.length,result},null,2));
