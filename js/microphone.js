const AudioContext = window.AudioContext || window.webkitAudioContext;

export const supported = Boolean(
  window.isSecureContext && navigator.mediaDevices?.getUserMedia && AudioContext,
);

const MIN_LEVEL = 0.003;
// Includes every pitch in the exercises, plus room for out-of-octave answers.
const MIN_HZ = 50;
const MAX_HZ = 2200;

function pitchDetector(sampleRate, stride) {
  const rate = sampleRate / stride;
  const minLag = Math.max(2, Math.floor(rate / MAX_HZ));
  const maxLag = Math.ceil(rate / MIN_HZ);
  const differences = new Float32Array(maxLag + 2);

  // YIN: find the first strong period instead of picking the loudest harmonic.
  return (samples) => {
    const end = samples.length - (maxLag + 1) * stride;
    const start = end - maxLag * stride;
    let sum = 0;
    for (let lag = 1; lag <= maxLag + 1; lag++) {
      let difference = 0;
      const offset = lag * stride;
      for (let i = start; i < end; i += stride) {
        const delta = samples[i] - samples[i + offset];
        difference += delta * delta;
      }
      sum += difference;
      differences[lag] = sum ? difference * lag / sum : 1;
      const period = lag - 1;
      if (period < minLag || differences[period] > 0.12 ||
          differences[period] >= differences[period - 1] || differences[period] > differences[lag]) continue;

      const left = differences[period - 1];
      const center = differences[period];
      const right = differences[period + 1];
      const refined = period + (left - right) / (2 * (left - 2 * center + right));
      const hz = rate / refined;
      if (hz >= MIN_HZ && hz <= MAX_HZ) return Math.round(69 + 12 * Math.log2(hz / 440));
      return null;
    }
    return null;
  };
}

function noteDetector(analyser, sampleRate, stride, onNote) {
  const samples = new Float32Array(analyser.fftSize);
  const tail = Math.round(sampleRate * 0.015);
  const pitch = pitchDetector(sampleRate, stride);
  let envelope = 0;
  let quietFrames = 0;
  let candidate = null;
  let stableFrames = 0;
  let played = null;
  let playedAt = -Infinity;

  return (now) => {
    analyser.getFloatTimeDomainData(samples);
    let energy = 0;
    for (let i = samples.length - tail; i < samples.length; i++) energy += samples[i] ** 2;
    const level = Math.sqrt(energy / tail);
    const attack = level > envelope * 1.8 && level - envelope > MIN_LEVEL;
    envelope = Math.max(level, envelope * 0.85);

    if (level < MIN_LEVEL) {
      if (++quietFrames >= 2) played = null;
    } else {
      quietFrames = 0;
      // Re-arm on a new strike even when the previous note is still ringing.
      if (attack && now - playedAt > 170) played = null;
    }

    const note = level >= MIN_LEVEL && !attack ? pitch(samples) : null;
    if (note !== candidate) {
      candidate = note;
      stableFrames = 0;
    }
    if (note !== null && note !== played && ++stableFrames >= 3) {
      played = note;
      playedAt = now;
      onNote(note);
    }
  };
}

/** Call from a user gesture. The stream is analysed locally and never sent to the speakers. */
export function listen(onNote, onEnd) {
  let ctx;
  let tracks = [];
  let frame = 0;
  let stopped = false;

  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    tracks.forEach((track) => track.stop());
    ctx?.close().catch(() => {});
  }

  const ready = (async () => {
    ctx = new AudioContext();
    const capture = navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    }).then((stream) => {
      const inputTracks = stream.getAudioTracks();
      if (stopped) {
        inputTracks.forEach((track) => track.stop());
        return;
      }
      tracks = inputTracks;
      return stream;
    });
    const [stream] = await Promise.all([capture, ctx.resume()]);
    if (stopped) return;
    if (!tracks.some((track) => track.readyState === 'live')) throw new Error('No live audio track');
    tracks.forEach((track) => track.addEventListener('ended', onEnd, { once: true }));

    const stride = Math.max(1, Math.round(ctx.sampleRate / 12000));
    const analyser = ctx.createAnalyser();
    const samplesNeeded = 2 * ctx.sampleRate / MIN_HZ + 3 * stride;
    analyser.fftSize = 2 ** Math.ceil(Math.log2(samplesNeeded));
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = ctx.sampleRate / stride * 0.3;
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 35;
    ctx.createMediaStreamSource(stream).connect(highpass).connect(lowpass).connect(analyser);

    const detect = noteDetector(analyser, ctx.sampleRate, stride, onNote);
    let last = 0;
    function sample(now) {
      frame = requestAnimationFrame(sample);
      if (now - last < 27 || ctx.state !== 'running') return;
      last = now;
      detect(now);
    }
    frame = requestAnimationFrame(sample);
  })().catch((err) => {
    stop();
    throw err;
  });

  return { ready, stop };
}
