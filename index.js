const express = require('express');
const app = express();
app.use(express.json());

const SKILL_ID = 'amzn1.ask.skill.b1b34f1d-5964-4aa6-a3e9-23e8e4c6a478';
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

function responder(texto, encerrar = false, historico = []) {
  return {
    version: '1.0',
    sessionAttributes: { historico },
    response: {
      outputSpeech: { type: 'PlainText', text: texto },
      reprompt: encerrar ? undefined : { outputSpeech: { type: 'PlainText', text: 'Pode perguntar.' } },
      shouldEndSession: encerrar
    }
  };
}

async function perguntarGemini(contents) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: 'Responda em português do Brasil, em no máximo 4 frases curtas, sem markdown, listas ou emojis. A resposta será falada em voz alta.' }] },
      contents
    }),
    signal: AbortSignal.timeout(6000) // a Alexa desiste em cerca de 8 s
  });
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${await r.text()}`);
  const dados = await r.json();
  const partes = dados.candidates?.[0]?.content?.parts || [];
  const texto = partes.map(p => p.text || '').join('').replace(/[*#_`]/g, '').trim();
  if (!texto) throw new Error('Gemini devolveu resposta vazia');
  return texto;
}

app.get('/', (req, res) => res.send('Servidor no ar'));

app.post(['/', '/alexa'], async (req, res) => {
  const body = req.body || {};
  const skillId = body.context?.System?.application?.applicationId;
  if (skillId !== SKILL_ID) return res.status(403).send('Skill não autorizada');

  const { type, intent, reason } = body.request;
  const historico = body.session?.attributes?.historico || [];
  console.log('Requisição:', type, intent?.name || reason || '');

  if (type === 'LaunchRequest') return res.json(responder('Inteligência máxima ativada. O que quer saber?'));
  if (type === 'SessionEndedRequest') return res.json({ version: '1.0', response: {} });

  switch (intent?.name) {
    case 'AMAZON.StopIntent':
    case 'AMAZON.CancelIntent':
    case 'AMAZON.NavigateHomeIntent':
      return res.json(responder('Até mais.', true));
    case 'PerguntaIntent': {
      const pergunta = intent.slots?.pergunta?.value;
      if (!pergunta) break;
      const contents = [...historico, { role: 'user', parts: [{ text: pergunta }] }];
      try {
        const resposta = await perguntarGemini(contents);
        const novo = [...contents, { role: 'model', parts: [{ text: resposta }] }].slice(-6);
        return res.json(responder(resposta, false, novo));
      } catch (erro) {
        console.error(erro.message);
        return res.json(responder('Não consegui falar com o Gemini agora. Tente de novo.', false, historico));
      }
    }
  }
  return res.json(responder('Comece com explique, crie, ou me fale sobre.', false, historico));
});

app.listen(process.env.PORT || 3000, () => console.log('Servidor iniciado'));
