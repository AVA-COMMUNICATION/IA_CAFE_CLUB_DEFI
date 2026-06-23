/**
 * Service OpenAI cote serveur Apps Script.
 * Premiere version: les appels reels sont desactives par defaut et aucune fonction
 * ne permet de saisir ou stocker une cle API dans le code.
 */

function callOpenAI(messages, options) {
  var startedAt = Date.now();
  var config = options || {};
  var model = config.model || getConfiguredOpenAiModel_();

  if (!areOpenAiCallsEnabled_()) {
    return buildOpenAiServiceResult_({
      status: 'disabled',
      model: model,
      durationMs: Date.now() - startedAt,
      text: '',
      error: 'Appels OpenAI desactives pendant la validation backend.'
    });
  }

  var apiKey = getScriptProperty_(IA_CAFE_CONFIG.SCRIPT_PROPERTIES.OPENAI_API_KEY);
  if (!apiKey) {
    return buildOpenAiServiceResult_({
      status: 'missing_api_key',
      model: model,
      durationMs: Date.now() - startedAt,
      text: '',
      error: 'Cle OpenAI absente des proprietes Apps Script.'
    });
  }

  if (!model) {
    return buildOpenAiServiceResult_({
      status: 'missing_model',
      model: '',
      durationMs: Date.now() - startedAt,
      text: '',
      error: 'Modele OpenAI non configure dans les proprietes Apps Script.'
    });
  }

  var requestPayload = {
    model: model,
    input: messages,
    temperature: config.temperature || IA_CAFE_CONFIG.DEFAULTS.TEMPERATURE,
    max_output_tokens: config.maxOutputTokens || IA_CAFE_CONFIG.DEFAULTS.MAX_OUTPUT_TOKENS
  };

  try {
    var response = UrlFetchApp.fetch(getConfiguredOpenAiApiUrl_(), {
      method: 'post',
      contentType: 'application/json',
      headers: {
        Authorization: 'Bearer ' + apiKey
      },
      payload: JSON.stringify(requestPayload),
      muteHttpExceptions: true
    });

    var statusCode = response.getResponseCode();
    var body = response.getContentText();
    var parsed = safeJsonParse_(body);

    if (statusCode < 200 || statusCode >= 300) {
      return buildOpenAiServiceResult_({
        status: 'http_error',
        model: model,
        durationMs: Date.now() - startedAt,
        text: '',
        error: 'Erreur HTTP OpenAI: ' + statusCode,
        raw: parsed || body
      });
    }

    return buildOpenAiServiceResult_({
      status: 'ok',
      model: model,
      durationMs: Date.now() - startedAt,
      text: extractOpenAiText_(parsed),
      inputTokens: extractInputTokens_(parsed),
      outputTokens: extractOutputTokens_(parsed),
      raw: parsed
    });
  } catch (error) {
    return buildOpenAiServiceResult_({
      status: 'exception',
      model: model,
      durationMs: Date.now() - startedAt,
      text: '',
      error: error && error.message ? error.message : String(error)
    });
  }
}

function buildOpenAiServiceResult_(entry) {
  return {
    text: entry.text || '',
    model: entry.model || '',
    tokensInput: Number(entry.inputTokens || 0),
    tokensOutput: Number(entry.outputTokens || 0),
    durationMs: Number(entry.durationMs || 0),
    status: entry.status || 'unknown',
    error: entry.error || null,
    raw: entry.raw || null
  };
}

function safeJsonParse_(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    return null;
  }
}

function extractOpenAiText_(response) {
  if (!response) return '';
  if (response.output_text) return response.output_text;

  var chunks = [];
  var output = response.output || [];
  output.forEach(function(item) {
    (item.content || []).forEach(function(content) {
      if (content.text) chunks.push(content.text);
    });
  });
  return chunks.join('\n').trim();
}

function extractInputTokens_(response) {
  if (!response || !response.usage) return 0;
  return response.usage.input_tokens || response.usage.prompt_tokens || 0;
}

function extractOutputTokens_(response) {
  if (!response || !response.usage) return 0;
  return response.usage.output_tokens || response.usage.completion_tokens || 0;
}

