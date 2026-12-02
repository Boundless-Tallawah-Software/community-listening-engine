import { getDatabase, internalError, jsonResponse, textValue } from './_shared.js';

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('content-type')?.includes('application/json')) {
    return jsonResponse({ detail: 'Content-Type must be application/json.' }, 415);
  }

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ detail: 'Request body must be valid JSON.' }, 400);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return jsonResponse({ detail: 'Request body must be a JSON object.' }, 400);
  }

  const checkoutSessionId = textValue(data.checkout_session_id, 255);
  const utmSource = textValue(data.utm_source, 200);
  const utmMedium = textValue(data.utm_medium, 200);
  const utmCampaign = textValue(data.utm_campaign, 200);
  const utmTerm = textValue(data.utm_term, 200);
  const utmContent = textValue(data.utm_content, 200);
  const offerCode = textValue(data.offer_code, 100);

  const hasTracking = checkoutSessionId || utmSource || utmMedium || utmCampaign || utmTerm || utmContent;
  if (!hasTracking) {
    return jsonResponse({ status: 'skipped', message: 'No tracking parameters provided.' });
  }

  const database = getDatabase({ env });
  if (!database) return jsonResponse({ detail: 'Database is unavailable.' }, 503);

  try {
    await database.prepare(
      `INSERT INTO payment_audit_logs
        (checkout_session_id, utm_source, utm_medium, utm_campaign, utm_term, utm_content, offer_code)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      checkoutSessionId || null,
      utmSource || null,
      utmMedium || null,
      utmCampaign || null,
      utmTerm || null,
      utmContent || null,
      offerCode || null,
    ).run();

    return jsonResponse({ status: 'logged' }, 201);
  } catch {
    return internalError();
  }
}
