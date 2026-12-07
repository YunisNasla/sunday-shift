// Shared bits for the API routes.

// Browsers can't send application/json cross-site without a CORS preflight, which this app never
// answers. Requiring it stops other websites from starting or cancelling runs through your browser.
export const isJson = (req: Request) => (req.headers.get('content-type') ?? '').startsWith('application/json');

export const error = (status: number, message: string, extra: object = {}) =>
  Response.json({ error: message, ...extra }, { status });
