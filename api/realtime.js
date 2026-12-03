// Native Node HTTP server export: Vercel handles the WebSocket upgrade. This
// function and the Next frontend/API are built into the same Vercel project.
import server from '../server.js';
export const config={maxDuration:300};
export default server;
