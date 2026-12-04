'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Play,Square,RotateCcw} from 'lucide-react';
import {decodeLandmarkSample} from '@/lib/sign-contributions';
import {drawHands} from '@/lib/signs/drawing';

export function LandmarkPlayer({ samples }) {
  const canvasRef = useRef(null);
  const [sampleIndex, setSampleIndex] = useState(0);
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const { sequences, error } = useMemo(() => {
    try {
      return {
        sequences: (samples || []).map(sample => {
          if (Array.isArray(sample)) return sample.map((points, index) => ({ timeMs: index * 100, hands: [{ handedness: 'Unknown', points }] }));
          return decodeLandmarkSample(sample);
        }),
        error: ''
      };
    } catch (decodeError) {
      return { sequences: [], error: decodeError.message };
    }
  }, [samples]);
  const sequence = sequences[sampleIndex] || [];
  const frame = sequence[frameIndex];

  useEffect(() => {
    drawHands(canvasRef.current, frame?.hands);
  }, [frame]);

  useEffect(() => {
    if (!playing || !sequence.length) return undefined;
    const nextIndex = frameIndex + 1;
    const delay = nextIndex >= sequence.length ? 90 : Math.max(1, sequence[nextIndex].timeMs - sequence[frameIndex].timeMs);
    const timer = window.setTimeout(() => {
      if (nextIndex >= sequence.length) {
        setPlaying(false);
        setFrameIndex(0);
      } else {
        setFrameIndex(nextIndex);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [frameIndex, playing, sequence]);

  if (error) return <p className="sign-empty-preview" role="alert">Could not read this landmark sequence: {error}</p>;
  if (!sequences.length) return <p className="sign-empty-preview">No landmark examples are available.</p>;
  return <div className="sign-sequence landmark-player">
    <div className="sign-skeleton"><canvas ref={canvasRef} aria-label={`Landmark frame ${frameIndex + 1} of ${sequence.length}`}/></div>
    <div className="sign-sequence-controls">
      {sequences.length > 1 && <label>EXAMPLE <select value={sampleIndex} onChange={event => { setSampleIndex(Number(event.target.value)); setFrameIndex(0); setPlaying(false); }}>
        {sequences.map((sample, index) => <option value={index} key={index}>Example {index + 1} · {sample.length} frames</option>)}
      </select></label>}
      <button className="sign-icon-button" type="button" onClick={() => setPlaying(value => !value)} aria-label={playing ? 'Pause sequence' : 'Play sequence'}>{playing ? <Square size={14}/> : <Play size={14}/>}</button>
      <button className="sign-icon-button" type="button" aria-label="Replay sequence" onClick={()=>{setFrameIndex(0);setPlaying(true);}}><RotateCcw size={14}/></button>
      <span>{frameIndex + 1}/{sequence.length}</span>
    </div>
  </div>;
}

