/**
 * Routes Web App Apps Script.
 * Les routes sont preparees pour validation backend; les appels IA reels restent
 * desactives tant que la propriete ENABLE_OPENAI_CALLS n est pas explicitement
 * configuree a true dans Apps Script.
 */

function doPost(e) {
  var payload = parsePostPayload_(e);
  var route = normalizeText_(payload.route);

  try {
    switch (route) {
      case IA_CAFE_CONFIG.ROUTES.ANALYZE_CHALLENGE:
        return buildJsonResponse_(handleAnalyzeChallenge_(payload));
      case IA_CAFE_CONFIG.ROUTES.GENERATE_DELIVERABLE:
        return buildJsonResponse_(handleGenerateDeliverable_(payload));
      case IA_CAFE_CONFIG.ROUTES.PREPARE_VISUAL_BRIEF:
        return buildJsonResponse_(handlePrepareVisualBrief_(payload));
      case IA_CAFE_CONFIG.ROUTES.LOG_EVENT:
        return buildJsonResponse_(handleLogEvent_(payload));
      default:
        return buildJsonResponse_(buildError_(route, 'Route inconnue ou absente.', {
          expectedRoutes: Object.keys(IA_CAFE_CONFIG.ROUTES).map(function(key) {
            return IA_CAFE_CONFIG.ROUTES[key];
          })
        }));
    }
  } catch (error) {
    return buildJsonResponse_(buildError_(route, error.message || String(error), null));
  }
}

function doGet() {
  return buildJsonResponse_(buildSuccess_('health', {
    service: 'IA Cafe Club backend',
    version: IA_CAFE_CONFIG.VERSION,
    openAiCallsEnabled: areOpenAiCallsEnabled_(),
    routes: Object.keys(IA_CAFE_CONFIG.ROUTES).map(function(key) {
      return IA_CAFE_CONFIG.ROUTES[key];
    })
  }, null));
}

function handleAnalyzeChallenge_(payload) {
  var prompt = buildAnalysisPrompt(payload);
  var openAiResult = callOpenAI(prompt.messages, payload.options || {});
  var data = openAiResult.status === 'ok' && openAiResult.text
    ? parseAiJsonOrWrap_(openAiResult.text)
    : buildLocalAnalysisFallback_(payload);

  return buildSuccess_(IA_CAFE_CONFIG.ROUTES.ANALYZE_CHALLENGE, {
    analysis: data,
    schema: prompt.schema,
    engineStatus: openAiResult.status
  }, buildUsage_(openAiResult));
}

function handleGenerateDeliverable_(payload) {
  var prompt = buildDeliverablePrompt(payload);
  var openAiResult = callOpenAI(prompt.messages, payload.options || {});
  var data = openAiResult.status === 'ok' && openAiResult.text
    ? parseAiJsonOrWrap_(openAiResult.text)
    : buildLocalDeliverableFallback_(payload);

  return buildSuccess_(IA_CAFE_CONFIG.ROUTES.GENERATE_DELIVERABLE, {
    deliverable: data,
    schema: prompt.schema,
    engineStatus: openAiResult.status
  }, buildUsage_(openAiResult));
}

function handlePrepareVisualBrief_(payload) {
  var prompt = buildVisualBriefPrompt(payload);
  var openAiResult = callOpenAI(prompt.messages, payload.options || {});
  var data = openAiResult.status === 'ok' && openAiResult.text
    ? parseAiJsonOrWrap_(openAiResult.text)
    : buildLocalDeliverableFallback_({
      theme: 'Visuel',
      angle: payload.angle,
      challenge: payload.challenge
    });

  return buildSuccess_(IA_CAFE_CONFIG.ROUTES.PREPARE_VISUAL_BRIEF, {
    visualBrief: data,
    schema: prompt.schema,
    engineStatus: openAiResult.status
  }, buildUsage_(openAiResult));
}

function handleLogEvent_(payload) {
  var moduleName = normalizeText_(payload.module);
  var result;

  if (moduleName === 'visual_brief') {
    result = logVisualRequest(payload);
  } else {
    result = logIaUsage({
      module: moduleName || 'manual_event',
      theme: payload.theme,
      challenge: payload.challenge,
      angle: payload.angle,
      model: payload.model,
      tokensInput: payload.tokensInput,
      tokensOutput: payload.tokensOutput,
      durationMs: payload.durationMs,
      response: payload.response,
      validationStatus: payload.validationStatus
    });
  }

  return buildSuccess_(IA_CAFE_CONFIG.ROUTES.LOG_EVENT, {
    logged: result.ok,
    estimatedCost: result.estimatedCost === undefined ? null : result.estimatedCost
  }, null);
}

function parsePostPayload_(e) {
  if (!e || !e.postData || !e.postData.contents) return {};
  var parsed = safeJsonParse_(e.postData.contents);
  if (!parsed) throw new Error('Payload JSON invalide.');
  return parsed;
}

function parseAiJsonOrWrap_(text) {
  var parsed = safeJsonParse_(text);
  return parsed || { texte: text };
}

function buildUsage_(openAiResult) {
  return {
    model: openAiResult.model || '',
    tokensInput: openAiResult.tokensInput || 0,
    tokensOutput: openAiResult.tokensOutput || 0,
    durationMs: openAiResult.durationMs || 0,
    status: openAiResult.status,
    error: openAiResult.error
  };
}

