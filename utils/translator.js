const TRANSLATE_URL = 'https://translation.googleapis.com/language/translate/v2';

class TranslateApiError extends Error {
    constructor(statusCode, body) {
        super(`${statusCode} - ${JSON.stringify(body)}`);
        this.name = 'TranslateApiError';
        this.statusCode = statusCode;
        this.error = body;
    }
}

class Translator {

    constructor(sourceLang, exportsLang, apiKey) {
        this.sourceLang = sourceLang;
        this.exportsLang = exportsLang;
        this.apiKey = apiKey;
    }

    async translateJson(json) {
        const result = {};
        for (const lang of this.exportsLang) {
            result[lang] = {};
            await this.iterateJson(json, result[lang], lang);
        }
        return result;
    }

    async iterateJson(json, result, lang) {
        for (const key in json) {
            if (json.hasOwnProperty(key)) {
                if (typeof json[key] === typeof {}) {
                    result[key] = {};
                    await this.iterateJson(json[key], result[key], lang);
                } else {
                    result[key] = await this.translateText(json[key], lang);
                }
            } else {
                throw "Error in JSON format";
            }
        }
        return true;
    }

    async translateText(text, lang) {
        const params = { source: this.sourceLang, target: lang, q: text, key: this.apiKey };
        const url = new URL(TRANSLATE_URL);
        for (const [name, value] of Object.entries(params)) {
            if (value !== undefined) {
                url.searchParams.append(name, value === null ? '' : value);
            }
        }

        const response = await fetch(url, { method: 'POST' });
        const raw = await response.text();
        let body;
        try {
            body = JSON.parse(raw);
        } catch {
            body = raw;
        }

        if (!response.ok) {
            throw new TranslateApiError(response.status, body);
        }
        return body.data.translations[0].translatedText;
    }
}

module.exports = Translator;
module.exports.TranslateApiError = TranslateApiError;
