import { RingApi } from "ring-client-api";
import { ringRefreshToken, persistRefreshToken } from "./config.js";

const ffmpegPath = process.env.FFMPEG_PATH || "/usr/bin/ffmpeg";

export function createRingApi(): RingApi {
  if (!ringRefreshToken) {
    throw new Error("Missing RING_REFRESH_TOKEN in .env");
  }

  const ringApi = new RingApi({
    refreshToken: ringRefreshToken,
    debug: true,
    ffmpegPath,
    cameraStatusPollingSeconds: 30,
    locationModePollingSeconds: 30,
  });

  ringApi.onRefreshTokenUpdated.subscribe(async ({ oldRefreshToken, newRefreshToken }) => {
    await persistRefreshToken(oldRefreshToken, newRefreshToken);
  });

  return ringApi;
}
