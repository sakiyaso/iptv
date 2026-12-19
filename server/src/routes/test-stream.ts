import type { FastifyInstance } from "fastify";

const SAMPLE_RATE = 8000;
const SECONDS = 60;
const DATA_SIZE = SAMPLE_RATE * SECONDS;

/** Builds a 60 second 8 kHz mono 8-bit PCM WAV file that contains silence. */
function buildSilentWav(): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + DATA_SIZE, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE, 28);
  header.writeUInt16LE(1, 32);
  header.writeUInt16LE(8, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(DATA_SIZE, 40);
  // 8-bit PCM silence is the midpoint value 0x80.
  return Buffer.concat([header, Buffer.alloc(DATA_SIZE, 0x80)]);
}

const SILENT_WAV = buildSilentWav();

/** Local test stream so playback can be tried without public streams. */
export function registerTestStreamRoutes(app: FastifyInstance): void {
  app.get("/api/test-stream/silence.wav", (_request, reply) =>
    reply.type("audio/wav").header("cache-control", "no-store").send(SILENT_WAV),
  );
}
